import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createContext, runInContext } from "node:vm";

const installer = await readFile(new URL("./installer.js", import.meta.url), "utf8");
const commit = "a".repeat(40);
const folder = `releases/${commit}/`;
const binaries = new Map();

function part(name, offset, size) {
    const path = `${folder}${name}.bin`;
    const data = new Uint8Array(size).fill(name.length);
    binaries.set(path, data);
    return { path, offset, size, sha256: createHash("sha256").update(data).digest("hex") };
}

const partition = part("partition-table", 0x8000, 0xc00);
const updateParts = [part("app", 0x10000, 256), part("otadata", 0x510000, 0x2000)];
const installParts = [part("bootloader", 0x1000, 256), partition, ...updateParts];

function fixture(device = {}) {
    const controls = new Map();
    const statuses = ["browser", "failed", "chip", "layout", "done"];
    const messages = Object.fromEntries(statuses.map((status) => [status, status]));
    const calls = [];
    const context = createContext({
        crypto: webcrypto,
        URL,
        Uint8Array,
        window: { isSecureContext: false },
        console: { error() {} },
        document: {
            querySelector(selector) {
                if (!controls.has(selector)) controls.set(selector, {});
                return controls.get(selector);
            },
        },
        navigator: {
            serial: {
                requestPort() {
                    calls.push("open");
                    return {};
                },
            },
        },
        fetch: async (target) => {
            const url = new URL(target);
            assert.equal(url.origin, "https://spurenleser-tracker.github.io");
            const path = url.pathname.replace(/^\/firmware\//, "");
            if (path === "manifest.json" || path === "manifest-install.json") {
                const parts = path === "manifest.json" ? updateParts : installParts;
                return {
                    ok: true,
                    json: async () => ({
                        board_id: device.boardId ?? "lilygo_t_sim7000g_20200415",
                        chip: "esp32",
                        layout_id: "tracker_ota_v1",
                        flash_size: 0x1000000,
                        commit,
                        version: "1.2.3",
                        partition_table: partition,
                        builds: [{ chipFamily: "ESP32", parts }],
                    }),
                };
            }
            const data = binaries.get(path).slice();
            if (device.corrupt && path.endsWith("/app.bin")) data[0] ^= 0xff;
            return { ok: true, arrayBuffer: async () => data.buffer };
        },
        flasher: {
            Transport: class {
                async disconnect() { calls.push("disconnect"); }
            },
            ESPLoader: class {
                chip = { CHIP_NAME: device.chip ?? "ESP32" };
                async main() {}
                async detectFlashSize() { return device.flashSize ?? "16MB"; }
                async readFlash(offset, size) {
                    assert.equal(offset, partition.offset);
                    assert.equal(size, partition.size);
                    calls.push("read");
                    if (device.readError) throw new Error("Read rejected");
                    return device.wrongLayout ? new Uint8Array(size) : binaries.get(partition.path);
                }
                async writeFlash(options) {
                    calls.push("write");
                    if (device.writeError) throw new Error("Write rejected");
                    context.writes = options;
                }
                async after() { calls.push("reset"); }
            },
        },
    });
    controls.set("#install-status", { dataset: { messages: JSON.stringify(messages) } });
    runInContext(installer, context);
    const run = (code) => runInContext(code, context);
    return {
        calls,
        context,
        status: () => controls.get("#install-status").textContent,
        prepare: async (mode) => {
            context.firmware = await run(`prepare(${JSON.stringify(mode)})`);
            run("prepared = firmware");
        },
        flash: async (confirm = true) => {
            context.confirm = confirm;
            await run("confirmed.checked = confirm; flash(flasher)");
        },
    };
}

test("rejects a manifest for another board without connecting", async () => {
    const installer = fixture({ boardId: "other" });
    await assert.rejects(installer.prepare("update"), /does not match/);
    await installer.flash();
    assert.deepEqual(installer.calls, []);
});

test("rejects a corrupt download without connecting", async () => {
    const installer = fixture({ corrupt: true });
    await assert.rejects(installer.prepare("update"), /verification failed/);
    await installer.flash();
    assert.deepEqual(installer.calls, []);
});

test("requires explicit board confirmation even after preparing firmware", async () => {
    const installer = fixture();
    await installer.prepare("update");
    await installer.flash(false);
    assert.deepEqual(installer.calls, []);
});

for (const [label, device] of [
    ["wrong ESP32 family", { chip: "ESP32-S3" }],
    ["wrong flash size", { flashSize: "4MB" }],
]) {
    test(`rejects ${label} before writing`, async () => {
        const installer = fixture(device);
        await installer.prepare("update");
        await installer.flash();
        assert.equal(installer.status(), "chip");
        assert.deepEqual(installer.calls, ["open", "reset", "disconnect"]);
    });
}

test("rejects a mismatched partition table before writing", async () => {
    const installer = fixture({ wrongLayout: true });
    await installer.prepare("update");
    await installer.flash();
    assert.equal(installer.status(), "layout");
    assert.deepEqual(installer.calls, ["open", "read", "reset", "disconnect"]);
});

for (const [stage, device, calls] of [
    ["read", { readError: true }, ["open", "read", "disconnect"]],
    ["write", { writeError: true }, ["open", "read", "write", "disconnect"]],
]) {
    test(`disconnects without trying to boot after a failed ${stage}`, async () => {
        const installer = fixture(device);
        await installer.prepare("update");
        await installer.flash();
        assert.equal(installer.status(), "failed");
        assert.deepEqual(installer.calls, calls);
    });
}

for (const [mode, offsets, calls] of [
    ["update", [0x10000, 0x510000], ["open", "read", "write", "reset", "disconnect"]],
    ["install", [0x1000, 0x8000, 0x10000, 0x510000], ["open", "write", "reset", "disconnect"]],
]) {
    test(`writes only the ${mode} parts with full-chip erase disabled`, async () => {
        const installer = fixture();
        await installer.prepare(mode);
        await installer.flash();
        assert.equal(installer.status(), "done");
        assert.deepEqual(installer.calls, calls);
        const { eraseAll, fileArray } = installer.context.writes;
        assert.equal(eraseAll, false);
        assert.deepEqual(Array.from(fileArray, ({ address }) => address), offsets);
    });
}
