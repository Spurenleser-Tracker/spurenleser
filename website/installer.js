const firmwareSite = "https://spurenleser-tracker.github.io/firmware/";
const flasherUrl = "https://unpkg.com/esptool-js@0.7.1/bundle.js";
const profiles = {
    tsim: {
        base: firmwareSite,
        board: "lilygo_t_sim7000g_20200415",
        project: "spurtrak_tsim7000g_20200415",
        layout: "tracker_ota_v1",
        tableHash: "011c7b20a6a6825b175aa927efb245e8e25baeb4353e8d0a179da9598adf4578",
        flashMB: 16, flashHeader: 0x40, appSize: 0x300000, ota: 0x510000,
    },
    tcall: {
        base: firmwareSite + "tcall/",
        board: "lilygo_t_call_a7670_v1_0",
        project: "spurtrak_tcall_a7670_v10",
        layout: "tcall_ota_4m_v1",
        tableHash: "7a0156be586dc3f6da3e5c04caf2d87cd9c06a8edbe0c2655cade7b112cabeec",
        flashMB: 4, flashHeader: 0x20, appSize: 0x140000, ota: 0xe000,
    },
};

const board = document.querySelector("#board");
const options = document.querySelector("#install-options");
const confirmed = document.querySelector("#board-confirmed");
const status = document.querySelector("#install-status");
const release = document.querySelector("#firmware-release");
const version = document.querySelector("#firmware-version");
const source = document.querySelector("#firmware-source");
const progress = document.querySelector("#flash-progress");
const button = document.querySelector("#flash-button");
const messages = JSON.parse(status.dataset.messages);

let prepared;
let selection = 0;

function show(key) {
    status.textContent = messages[key];
}

async function download(url, cache = "default") {
    const response = await fetch(url, { cache, redirect: "error" });
    if (!response.ok) {
        throw new Error(`Download failed: ${response.status} ${url}`);
    }
    return response;
}

async function sha256(data) {
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function checkPart(part, offset, commit, profile) {
    if (!part) throw new Error(`Invalid firmware part at ${offset}`);
    const limit = offset === 0x10000 ? profile.appSize : 0x7000;
    const path = new URL(part.path, profile.base);
    const folder = `${profile.base}releases/${commit}/`;
    const filename = path.href.slice(folder.length);
    if (part.offset !== offset || !Number.isSafeInteger(part.size) ||
        part.size < 1 || part.size > limit ||
        (offset === profile.ota && part.size !== 0x2000) ||
        (offset === 0x8000 && (part.size !== 0xc00 || part.sha256 !== profile.tableHash)) ||
        !path.href.startsWith(folder) || !/^[a-zA-Z0-9._-]+\.bin$/.test(filename) ||
        !/^[a-f0-9]{64}$/.test(part.sha256)) {
        throw new Error(`Invalid firmware part at ${offset}`);
    }
    return path;
}

async function downloadPart(part, url) {
    const data = new Uint8Array(await (await download(url)).arrayBuffer());
    if (data.length !== part.size || (await sha256(data)) !== part.sha256) {
        throw new Error(`Firmware verification failed: ${url}`);
    }
    return { data, address: part.offset };
}

function checkImages(files, manifest, profile) {
    const app = files.find((file) => file.address === 0x10000).data;
    const matches = (at, text) => Array.from(text, (c) => c.charCodeAt(0))
        .every((byte, i) => app[at + i] === byte);
    for (const { data, address } of files) {
        if ((address === 0x1000 || address === 0x10000) &&
            (data[0] !== 0xe9 || data[2] !== 2 || data[3] !== profile.flashHeader ||
             data[12] !== 0 || data[13] !== 0)) {
            throw new Error("Unexpected ESP32 image header");
        }
        if (address === profile.ota && !data.every((byte) => byte === 0xff)) {
            throw new Error("Unexpected OTA selection data");
        }
    }
    if (app.length < 396 || !matches(48, manifest.version + "\0") ||
        !matches(80, profile.project + "\0") || !matches(288, "SPUROTA1") ||
        !matches(296, profile.board + "\0") || !matches(344, "esp32\0") ||
        !matches(360, profile.layout + "\0") ||
        new DataView(app.buffer).getUint32(392, true) !== manifest.release) {
        throw new Error("Application does not match the selected board and release");
    }
}

async function prepare(mode, profile) {
    if (!profile || !["install", "update"].includes(mode)) throw new Error("Invalid selection");
    const update = mode === "update";
    const name = update ? "manifest.json" : "manifest-install.json";
    const manifest = await (await download(profile.base + name, "no-store")).json();
    const [build] = manifest.builds;
    const offsets = update ? [0x10000, profile.ota] : [0x1000, 0x8000, 0x10000, profile.ota];
    if (manifest.board_id !== profile.board || manifest.chip !== "esp32" || manifest.layout_id !== profile.layout ||
        manifest.project_name !== profile.project || manifest.flash_size !== profile.flashMB * 0x100000 ||
        !/^[a-f0-9]{40}$/.test(manifest.commit) ||
        typeof manifest.version !== "string" || !manifest.version.trim() ||
        manifest.builds.length !== 1 || build.chipFamily !== "ESP32" ||
        build.parts.length !== offsets.length) {
        throw new Error("Firmware manifest does not match this installer");
    }

    const parts = offsets.map((offset) => {
        const part = build.parts.find((entry) => entry.offset === offset);
        return { part, url: checkPart(part, offset, manifest.commit, profile) };
    });
    if (update) {
        const part = manifest.partition_table;
        parts.push({ part, url: checkPart(part, 0x8000, manifest.commit, profile) });
    }
    const files = await Promise.all(parts.map(({ part, url }) => downloadPart(part, url)));
    if (update) files.pop();
    checkImages(files, manifest, profile);
    return { manifest, files, profile, update };
}

async function chooseFirmware(mode) {
    const chosen = ++selection;
    prepared = undefined;
    confirmed.checked = false;
    release.hidden = true;
    progress.hidden = true;
    button.disabled = true;
    confirmed.disabled = true;
    const profile = profiles[board.value];
    if (!mode || !profile) {
        show("choose");
        return;
    }
    show("download");

    try {
        const firmware = await prepare(mode, profile);
        if (chosen === selection) {
            prepared = firmware;
            version.textContent = firmware.manifest.version;
            source.href = `https://github.com/Spurenleser-Tracker/firmware/commit/${firmware.manifest.commit}`;
            release.hidden = false;
            confirmed.disabled = false;
            show("ready");
            button.disabled = !confirmed.checked;
        }
    } catch (error) {
        if (chosen === selection) {
            console.error(error);
            show("unavailable");
        }
    }
}

async function flash({ ESPLoader, Transport }) {
    if (!prepared || profiles[board.value] !== prepared.profile || !confirmed.checked || options.disabled) {
        return;
    }
    const { files, profile, update } = prepared;
    options.disabled = true;
    button.disabled = true;
    progress.hidden = true;
    show("port");
    let transport;
    let loader;
    let result = "failed";
    try {
        const port = await navigator.serial.requestPort();
        show("connect");
        transport = new Transport(port);
        loader = new ESPLoader({ transport, baudrate: 460800 });
        await loader.main();
        if (loader.chip.CHIP_NAME !== "ESP32" || await loader.detectFlashSize() !== `${profile.flashMB}MB`) {
            result = "chip";
            return;
        }
        const installed = await loader.readFlash(0x8000, 0xc00);
        const blank = installed.length === 0xc00 && installed.every((byte) => byte === 0xff);
        if ((update || !blank) && await sha256(installed) !== profile.tableHash) {
            result = "layout";
            return;
        }

        const total = files.reduce((size, file) => size + file.data.length, 0);
        const preceding = files.map((_, index) =>
            files.slice(0, index).reduce((size, file) => size + file.data.length, 0));
        progress.value = 0;
        progress.hidden = false;
        show("write");
        await loader.writeFlash({
            fileArray: files,
            flashSize: "keep",
            flashMode: "keep",
            flashFreq: "keep",
            eraseAll: false,
            compress: true,
            reportProgress(index, written, length) {
                const complete = preceding[index] + files[index].data.length * written / length;
                progress.value = 100 * complete / total;
            },
        });
        await loader.after();
        progress.value = 100;
        confirmed.checked = false;
        result = "done";
    } catch (error) {
        if (!transport && error.name === "NotFoundError") {
            result = "ready";
        } else {
            console.error(error);
        }
    } finally {
        if (transport) {
            try {
                if (result === "chip" || result === "layout") {
                    await loader.after();
                }
            } catch (error) {
                console.error(error);
            }
            try {
                await transport.disconnect();
            } catch (error) {
                console.error(error);
            }
        }
        show(result);
        options.disabled = false;
        button.disabled = !confirmed.checked;
    }
}

function selectBoard() {
    for (const input of options.querySelectorAll("input[name=mode]")) {
        input.checked = false;
        input.disabled = !board.value;
    }
    for (const link of document.querySelectorAll(".languages a")) {
        link.search = board.value ? "?board=" + board.value : "";
    }
    chooseFirmware();
}

async function init() {
    const requested = new URL(window.location.href).searchParams.get("board");
    board.value = Object.hasOwn(profiles, requested) ? requested : "";
    selectBoard();
    if (!window.isSecureContext || !navigator.serial) {
        show("browser");
        return;
    }

    try {
        const flasher = await import(flasherUrl);
        options.addEventListener("change", (event) => {
            if (event.target === board) {
                selectBoard();
            } else if (event.target.name === "mode") {
                chooseFirmware(event.target.value);
            } else {
                button.disabled = !prepared || !confirmed.checked;
            }
        });
        button.addEventListener("click", () => flash(flasher));
        options.disabled = false;
    } catch (error) {
        console.error(error);
        show("library");
    }
}

init();
