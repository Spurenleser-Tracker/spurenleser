import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createContext, runInContext } from "node:vm";

const installer = await readFile(new URL("./installer.js", import.meta.url), "utf8");
const commit = "a".repeat(40);
const folder = `releases/${commit}/`;
const boards = {
    tsim: {
        id: "lilygo_t_sim7000g_20200415", layout: "tracker_ota_v1", project: "spurtrak_tsim7000g_20200415",
        mb: 16, header: 0x40, ota: 0x510000, base: "/firmware/",
    },
    tcall: {
        id: "lilygo_t_call_a7670_v1_0", layout: "tcall_ota_4m_v1", project: "spurtrak_tcall_a7670_v10",
        mb: 4, header: 0x20, ota: 0xe000, base: "/firmware/tcall/",
    },
};

function fixture(device = {}) {
    const key = device.board ?? "tsim";
    const board = boards[key];
    const binaries = new Map();
    function part(name, offset, data) {
        const path = `${folder}${name}.bin`;
        binaries.set(path, data);
        return { path, offset, size: data.length, sha256: createHash("sha256").update(data).digest("hex") };
    }
    const header = [0xe9, 0, 2, board.header];
    const app = new Uint8Array(512);
    app.set(header);
    for (const [at, text] of [[48, "1.2.3"], [80, board.project], [288, "SPUROTA1"],
        [296, device.imageId ?? board.id], [344, "esp32"], [360, board.layout]]) {
        app.set(Buffer.from(text), at);
    }
    new DataView(app.buffer).setUint32(392, 10203, true);
    const boot = new Uint8Array(256);
    boot.set(header);
    const partition = part("partition-table", 0x8000, new Uint8Array(0xc00).fill(0xaa));
    const updateParts = [part("app", 0x10000, app),
        part("otadata", device.ota ?? board.ota, new Uint8Array(0x2000).fill(0xff))];
    const installParts = [part("bootloader", 0x1000, boot), partition, ...updateParts];
    const controls = new Map();
    const statuses = ["browser", "failed", "chip", "layout", "done"];
    const messages = Object.fromEntries(statuses.map((status) => [status, status]));
    const calls = [];
    const context = createContext({
        crypto: webcrypto,
        URL,
        Uint8Array,
        window: { isSecureContext: false, location: { href: "https://example.org/install/?board=" + key } },
        console: { error() {} },
        document: {
            querySelectorAll: () => [],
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
            assert.ok(url.pathname.startsWith(board.base));
            const path = url.pathname.slice(board.base.length);
            if (path === "manifest.json" || path === "manifest-install.json") {
                const parts = path === "manifest.json" ? updateParts : installParts;
                return {
                    ok: true,
                    json: async () => ({
                        board_id: device.boardId ?? board.id,
                        chip: "esp32",
                        layout_id: board.layout,
                        project_name: board.project,
                        release: 10203,
                        flash_size: board.mb * 0x100000,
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
                async detectFlashSize() { return device.flashSize ?? `${board.mb}MB`; }
                async readFlash(offset, size) {
                    assert.equal(offset, partition.offset);
                    assert.equal(size, partition.size);
                    calls.push("read");
                    if (device.readError) throw new Error("Read rejected");
                    if (device.blank) return new Uint8Array(size).fill(0xff);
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
    controls.set("#install-options", { querySelectorAll: () => [] });
    runInContext(installer, context);
    if (!device.wrongPackageLayout) {
        runInContext(`profiles[board.value].tableHash = "${partition.sha256}"`, context);
    }
    const run = (code) => runInContext(code, context);
    return {
        calls,
        context,
        run,
        status: () => controls.get("#install-status").textContent,
        prepare: async (mode) => {
            context.firmware = await run(`prepare(${JSON.stringify(mode)}, profiles[board.value])`);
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

for (const [key, board] of Object.entries(boards)) {
    test(`${key} requires first installation on blank flash`, async () => {
        const installer = fixture({ board: key, blank: true });
        await installer.prepare("update");
        await installer.flash();
        assert.equal(installer.status(), "layout");
        assert.ok(!installer.calls.includes("write"));
    });

    for (const mode of ["update", "install"]) {
        test(`${key} writes only the ${mode} parts without erasing the chip`, async () => {
            const installer = fixture({ board: key, blank: mode === "install" });
            await installer.prepare(mode);
            await installer.flash();
            assert.equal(installer.status(), "done");
            assert.deepEqual(installer.calls, ["open", "read", "write", "reset", "disconnect"]);
            const { eraseAll, fileArray } = installer.context.writes;
            assert.equal(eraseAll, false);
            const offsets = mode === "install" ? [0x1000, 0x8000, 0x10000, board.ota] : [0x10000, board.ota];
            assert.deepEqual(Array.from(fileArray, ({ address }) => address), offsets);
        });

        for (const [label, device] of [
            ["other board's app", { imageId: "another_board" }],
            ["unreviewed table", { wrongPackageLayout: true }],
            ["OTA data overlapping NVS", { ota: 0x9000 }],
        ]) {
            test(`${key} rejects ${label} for ${mode} before USB`, async () => {
                const installer = fixture({ board: key, ...device });
                await assert.rejects(installer.prepare(mode), /does not match|Invalid firmware part/);
                assert.deepEqual(installer.calls, []);
            });
        }
        for (const [label, device, status] of [
            ["incompatible layout", { wrongLayout: true }, "layout"],
            ["other board's capacity", { flashSize: key === "tsim" ? "4MB" : "16MB" }, "chip"],
        ]) {
            test(`${key} blocks ${mode} on ${label}`, async () => {
                const installer = fixture({ board: key, ...device });
                await installer.prepare(mode);
                await installer.flash();
                assert.equal(installer.status(), status);
                assert.ok(!installer.calls.includes("write"));
            });
        }
    }
}

test("changing boards invalidates an in-flight download and confirmation", async () => {
    const installer = fixture();
    const pending = installer.run('chooseFirmware("update")');
    installer.run('board.value = "tcall"; selectBoard()');
    await pending;
    assert.equal(installer.run("prepared"), undefined);
    assert.ok(installer.run("button.disabled && !confirmed.checked && release.hidden"));
    await installer.flash();
    assert.deepEqual(installer.calls, []);
});
