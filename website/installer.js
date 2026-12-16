const firmwareSite = "https://matviienkop.github.io/spurenleser-firmware/";
const flasherUrl = "https://unpkg.com/esptool-js@0.7.1/bundle.js";
const board = "lilygo_t_sim7000g_20200415";
const layout = "tracker_ota_v1";
const updateOffsets = [0x10000, 0x510000];
const installOffsets = [0x1000, 0x8000, ...updateOffsets];
const maxSize = new Map([
    [0x1000, 0x7000],
    [0x8000, 0x1000],
    [0x10000, 0x300000],
    [0x510000, 0x2000],
]);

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

function checkPart(part, offset, commit) {
    const path = new URL(part.path, firmwareSite);
    const folder = `${firmwareSite}releases/${commit}/`;
    const filename = path.href.slice(folder.length);
    if (part.offset !== offset || !Number.isSafeInteger(part.size) ||
        part.size < 1 || part.size > maxSize.get(offset) ||
        (offset === 0x510000 && part.size !== 0x2000) ||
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

async function prepare(mode) {
    const update = mode === "update";
    const name = update ? "manifest.json" : "manifest-install.json";
    const manifest = await (await download(firmwareSite + name, "no-store")).json();
    const [build] = manifest.builds;
    const offsets = update ? updateOffsets : installOffsets;
    if (manifest.board_id !== board || manifest.chip !== "esp32" || manifest.layout_id !== layout ||
        manifest.flash_size !== 0x1000000 ||
        !/^[a-f0-9]{40}$/.test(manifest.commit) ||
        typeof manifest.version !== "string" || !manifest.version.trim() ||
        manifest.builds.length !== 1 || build.chipFamily !== "ESP32" ||
        build.parts.length !== offsets.length) {
        throw new Error("Firmware manifest does not match this installer");
    }

    const parts = offsets.map((offset) => {
        const part = build.parts.find((entry) => entry.offset === offset);
        return { part, url: checkPart(part, offset, manifest.commit) };
    });
    let partition;
    if (update) {
        partition = manifest.partition_table;
        parts.push({ part: partition, url: checkPart(partition, 0x8000, manifest.commit) });
    }
    const files = await Promise.all(parts.map(({ part, url }) => downloadPart(part, url)));
    if (partition) {
        files.pop();
    }
    return { manifest, files, partition };
}

async function chooseFirmware(mode) {
    const chosen = ++selection;
    prepared = undefined;
    confirmed.checked = false;
    release.hidden = true;
    progress.hidden = true;
    button.disabled = true;
    show("download");

    try {
        const firmware = await prepare(mode);
        if (chosen === selection) {
            prepared = firmware;
            version.textContent = firmware.manifest.version;
            source.href = `https://github.com/matviienkop/spurenleser-firmware/commit/${firmware.manifest.commit}`;
            release.hidden = false;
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
    if (!prepared || !confirmed.checked || options.disabled) {
        return;
    }
    const { files, partition } = prepared;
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
        if (loader.chip.CHIP_NAME !== "ESP32" || await loader.detectFlashSize() !== "16MB") {
            result = "chip";
            return;
        }
        if (partition) {
            const installed = await loader.readFlash(partition.offset, partition.size);
            if (await sha256(installed) !== partition.sha256) {
                result = "layout";
                return;
            }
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

async function init() {
    if (!window.isSecureContext || !navigator.serial) {
        show("browser");
        return;
    }

    try {
        const flasher = await import(flasherUrl);
        options.addEventListener("change", (event) => {
            if (event.target.name === "mode") {
                chooseFirmware(event.target.value);
            } else {
                button.disabled = !prepared || !confirmed.checked;
            }
        });
        button.addEventListener("click", () => flash(flasher));
        options.disabled = false;
        const mode = options.querySelector("input[name=mode]:checked");
        if (mode) {
            chooseFirmware(mode.value);
        } else {
            confirmed.checked = false;
            show("choose");
        }
    } catch (error) {
        console.error(error);
        show("library");
    }
}

init();
