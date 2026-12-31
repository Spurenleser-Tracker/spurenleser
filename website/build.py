"""Generate the localized Spurenleser landing and installer pages."""
import argparse
from html import escape
import json
from pathlib import Path
import shutil
import struct
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from xml.etree import ElementTree

import guides

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
SITE = "https://spurenleser-tracker.github.io/spurenleser/"
GITHUB = "https://github.com/Spurenleser-Tracker/"
BRANCH = "main"
LANGUAGES = {"en": "English", "ru": "Русский", "uk": "Українська", "de": "Deutsch"}
SECTIONS = ("features", "tracker", "screenshots", "system", "hardware", "limits", "start", "docs")
BOARDS = (
    ("T-SIM7000G", "PCB 20200415", "t-sim7000g"),
    ("T-Call A7670E", "V1.0 · H700", "t-call-a7670e"),
)
BOARD_ASSETS = [f"{slug}.png" for _, _, slug in BOARDS] + ["LILYGO-LICENSE.txt"]
SHOTS = ("map-portrait", "history-portrait", "stops", "profiles", "devices-portrait",
         "history-landscape", "web-map", "web-history")


def repo_file(repo, path):
    return f"{GITHUB}{repo}/blob/{BRANCH}/{path}"


DOC_LINKS = (
    repo_file("spurenleser", "README.md"),
    repo_file("android", "README.md"),
    repo_file("firmware", "README.md"),
    repo_file("backend", "README.md"),
    repo_file("backend", "firmware/README.md"),
)
START_LINKS = (
    repo_file("spurenleser", "docs/getting-started.md"),
    repo_file("android", "docs/building.md"),
)


def lang_path(lang):
    return "" if lang == "en" else f"{lang}/"


def installer_path(lang):
    return f"{lang_path(lang)}install/"


def shot(key, caption, prefix, ui, *, hero=False):
    file = f"assets/{key}.png"
    with (ROOT / file).open("rb") as image:
        header = image.read(24)
    if header[:8] != b"\x89PNG\r\n\x1a\n" or header[12:16] != b"IHDR":
        raise ValueError(f"{file} is missing a PNG header")
    width, height = struct.unpack(">II", header[16:24])
    label = escape(f'{ui["enlarge"]} · {caption["title"]}')
    load = ' fetchpriority="high"' if hero else ' loading="lazy" decoding="async"'
    wide = " shot-wide" if width > height else ""
    return f'''<figure class="shot{wide}">
      <a class="shot-link" href="{prefix}{file}" aria-label="{label}">
        <img src="{prefix}{file}" alt="{escape(caption['alt'])}" width="{width}" height="{height}"{load}>
        <span class="zoom" aria-hidden="true">↗</span>
      </a>
      <figcaption>{escape(caption['title'])}</figcaption>
    </figure>'''


def cards(items, links=None):
    if links is not None and len(items) != len(links):
        raise ValueError("Translated card count does not match the fixed link count")
    result = []
    for index, item in enumerate(items):
        title = escape(item["title"])
        if links is not None:
            title = f'<a href="{links[index]}">{title} <span aria-hidden="true">↗</span></a>'
        result.append(f'<article><h3>{title}</h3><p>{escape(item["body"])}</p></article>')
    return "".join(result)


def cadence_table(hardware):
    headers = hardware["tableHeaders"]
    headings = "".join(f'<th scope="col">{escape(header)}</th>' for header in headers)
    rows = []
    for label, *values in hardware["rows"]:
        if len(values) + 1 != len(headers):
            raise ValueError("Hardware reporting table rows must match its headers")
        cells = "".join(f"<td>{escape(value)}</td>" for value in values)
        rows.append(f'<tr><th scope="row">{escape(label)}</th>{cells}</tr>')
    return f'''<table aria-labelledby="hardware-title">
          <thead><tr>{headings}</tr></thead>
          <tbody>{"".join(rows)}</tbody>
        </table>'''


def render(lang, t, installer):
    prefix = "./" if lang == "en" else "../"
    canonical = SITE + lang_path(lang)
    if len(t["nav"]) != len(SECTIONS) or len(t["screenshots"]["items"]) != len(SHOTS):
        raise ValueError(f"{lang} has an incorrect navigation or screenshot count")
    ui = t["ui"]
    alternate = "".join(
        f'<link rel="alternate" hreflang="{key}" href="{SITE}{lang_path(key)}">'
        for key in LANGUAGES
    )
    nav_links = "".join(
        f'<a href="#{key}">{escape(label)}</a>' for key, label in zip(SECTIONS, t["nav"], strict=True)
    )
    language_links = []
    for key, name in LANGUAGES.items():
        current = ' aria-current="page"' if key == lang else ""
        language_links.append(
            f'<a href="{prefix}{lang_path(key)}" lang="{key}" hreflang="{key}" aria-label="{name}" title="{name}"{current}>{key.upper()}</a>'
        )
    start_links = "".join(
        f'<a class="text-link" href="{url}">{escape(label)} <span aria-hidden="true">↗</span></a>'
        for url, label in zip(START_LINKS, t["start"]["links"], strict=True)
    )
    images = t["screenshots"]["items"]
    gallery = "\n".join(shot(key, caption, prefix, ui) for key, caption in zip(SHOTS, images, strict=True))
    start_items = "".join(
        f'<li><h3>{escape(item["title"])}</h3><p>{escape(item["body"])}</p></li>'
        for item in t["start"]["items"]
    )
    return f'''<!doctype html>
<html lang="{lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f8f4">
  <title>{escape(t["title"])}</title>
  <meta name="description" content="{escape(t["description"])}">
  <link rel="canonical" href="{canonical}">
  {alternate}<link rel="alternate" hreflang="x-default" href="{SITE}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{escape(t["title"])}">
  <meta property="og:description" content="{escape(t["description"])}">
  <meta property="og:url" content="{canonical}">
  <meta property="og:image" content="{SITE}assets/history-landscape.png">
  <meta property="og:image:alt" content="{escape(images[-1]["alt"])}">
  <link rel="preload" as="image" href="{prefix}assets/map-portrait.png">
  <link rel="icon" type="image/svg+xml" href="{prefix}favicon.svg">
  <link rel="stylesheet" href="{prefix}style.css">
  <script src="{prefix}app.js" defer></script>
</head>
<body>
  <a class="skip" href="#main">{escape(ui["skip"])}</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="{prefix}{lang_path(lang)}"><img src="{prefix}favicon.svg" width="32" height="32" alt="">Spurenleser</a>
      <nav class="section-nav" aria-label="{escape(ui["navigation"])}">{nav_links}</nav>
      <nav class="languages" aria-label="{escape(ui["language"])}">{"".join(language_links)}</nav>
    </div>
  </header>
  <main id="main" tabindex="-1">
    <section class="hero wrap" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow">{escape(t["hero"]["eyebrow"])}</p>
        <h1 id="hero-title">{escape(t["hero"]["title"])}</h1>
        <p class="lead">{escape(t["hero"]["description"])}</p>
        <div class="hero-links">
          <a class="button primary" href="setup/server/">{escape(t["hero"]["primary"])} <span aria-hidden="true">→</span></a>
          <a class="button secondary" href="{prefix}demo/?lang={lang}">{escape(t["screenshots"]["demo"])} <span aria-hidden="true">↗</span></a>
          <a class="button secondary" href="#screenshots">{escape(t["hero"]["secondary"])}</a>
        </div>
      </div>
      <div class="hero-image">{shot(SHOTS[0], images[0], prefix, ui, hero=True)}</div>
    </section>
    <section class="features band" id="features" aria-labelledby="features-title">
      <div class="wrap"><h2 id="features-title">{escape(t["features"]["title"])}</h2>
      {external_note(list(LANGUAGES).index(lang), t["external"], "setup/")}
      <div class="cards">{cards(t["features"]["items"])}</div></div>
    </section>
    <section class="wrap block" id="tracker" aria-labelledby="tracker-title">
      <h2 id="tracker-title">{escape(t["tracker"]["title"])}</h2>
      <div class="cards">{cards(t["tracker"]["items"])}</div>
    </section>
    <section class="wrap block" id="screenshots" aria-labelledby="screenshots-title">
      <h2 id="screenshots-title">{escape(t["screenshots"]["title"])}</h2>
      <p class="note">{escape(t["screenshots"]["notice"])}</p>
      <p><a class="button secondary" href="{prefix}demo/?lang={lang}">{escape(t["screenshots"]["demo"])}</a></p>
      <div class="gallery">{gallery}</div>
    </section>
    <div class="band">
      <section class="wrap block" id="system" aria-labelledby="system-title">
        <h2 id="system-title">{escape(t["system"]["title"])}</h2>
        <p class="section-intro">{escape(t["system"]["body"])}</p>
        <div class="cards system-items">{cards(t["system"]["items"])}</div>
      </section>
      <section class="wrap hardware" id="hardware" aria-labelledby="hardware-title">
        <div class="hardware-inner"><h2 id="hardware-title">{escape(t["hardware"]["title"])}</h2>
        <p>{escape(t["hardware"]["body"])}</p>
        <a href="setup/boards/">{escape(guides.GUIDES["boards"][0][list(LANGUAGES).index(lang)])} →</a></div>
        <div class="cadence">
          {cadence_table(t["hardware"])}
          <p>{escape(t["hardware"]["note"])}</p>
        </div>
      </section>
    </div>
    <section class="wrap block" id="limits" aria-labelledby="limits-title">
      <h2 id="limits-title">{escape(t["limits"]["title"])}</h2>
      <div class="cards">{cards(t["limits"]["items"])}</div>
    </section>
    <section class="wrap block getting-started" id="start" aria-labelledby="start-title">
      <div>
        <h2 id="start-title">{escape(t["start"]["title"])}</h2>
        <div class="start-links">
          <a class="button primary" href="install/">{escape(installer["title"])}</a>
          {guide_links(lang)}
          {start_links}
        </div>
      </div>
      <ol class="steps">{start_items}</ol>
    </section>
    <section class="band" id="docs" aria-labelledby="docs-title">
      <div class="wrap block">
        <h2 id="docs-title">{escape(t["docs"]["title"])}</h2>
        <p class="note">{escape(t["docs"]["note"])}</p>
        <div class="cards doc-items">{cards(t["docs"]["items"], DOC_LINKS)}</div>
      </div>
    </section>
  </main>
  <footer>
    <div class="wrap footer-inner">
      <p>{escape(t["footer"])}</p>
      <a href="{GITHUB}spurenleser/tree/{BRANCH}">GitHub <span aria-hidden="true">↗</span></a>
    </div>
  </footer>
  <dialog class="lightbox" aria-label="{escape(ui["enlarge"])}">
    <div class="lightbox-body">
      <form method="dialog"><button autofocus aria-label="{escape(ui["close"])}">×</button></form>
      <img alt="">
      <p></p>
    </div>
  </dialog>
</body>
</html>
'''


def render_installer(lang, ui, t, *, tcall=True):
    tcall_option = '<option value="tcall">T-Call A7670E · V1.0 H700 · 4 MiB</option>' if tcall else ""
    prefix = "../" if lang == "en" else "../../"
    alternate = "".join(
        f'<link rel="alternate" hreflang="{key}" href="{SITE}{installer_path(key)}">'
        for key in LANGUAGES
    )
    language_links = []
    for key, name in LANGUAGES.items():
        current = ' aria-current="page"' if key == lang else ""
        language_links.append(
            f'<a href="{prefix}{installer_path(key)}" lang="{key}" hreflang="{key}" aria-label="{name}" title="{name}"{current}>{key.upper()}</a>'
        )
    messages = json.dumps(t["status"], ensure_ascii=False)
    return f'''<!doctype html>
<html lang="{lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f8f4">
  <title>{escape(t["title"])} | Spurenleser</title>
  <meta name="description" content="{escape(t["description"])}">
  <link rel="canonical" href="{SITE}{installer_path(lang)}">
  {alternate}<link rel="alternate" hreflang="x-default" href="{SITE}{installer_path("en")}">
  <link rel="icon" type="image/svg+xml" href="{prefix}favicon.svg">
  <link rel="stylesheet" href="{prefix}style.css">
  <script type="module" src="{prefix}installer.js"></script>
</head>
<body>
  <a class="skip" href="#main">{escape(ui["skip"])}</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="{prefix}{lang_path(lang)}"><img src="{prefix}favicon.svg" width="32" height="32" alt="">Spurenleser</a>
      <nav class="languages" aria-label="{escape(ui["language"])}">{"".join(language_links)}</nav>
    </div>
  </header>
  <main class="wrap block installer" id="main" tabindex="-1">
    <p class="eyebrow">LILYGO · ESP32</p>
    <h1>{escape(t["title"])}</h1>
    <p class="lead">{escape(t["description"])}</p>
    <p>{catalog_links(list(LANGUAGES).index(lang), SITE + lang_path(lang) + "setup/")}</p>
    <p>{escape(t["connect"])}</p>
    <fieldset id="install-options" disabled autocomplete="off">
      <legend>{escape(t["mode"])}</legend>
      <select id="board" name="board" required aria-label="{escape(t["board"])}">
        <option value="">{escape(t["board"])}</option>
        <option value="tsim">T-SIM7000G · PCB 20200415 · 16 MiB</option>
        {tcall_option}
      </select>
      <label class="install-option">
        <input type="radio" name="mode" value="update">
        <span><strong>{escape(t["update"])}</strong><span>{escape(t["updateHelp"])}</span></span>
      </label>
      <label class="install-option">
        <input type="radio" name="mode" value="install">
        <span><strong>{escape(t["install"])}</strong><span>{escape(t["installHelp"])}</span></span>
      </label>
      <label class="install-confirm"><input type="checkbox" id="board-confirmed"> {escape(t["confirm"])}</label>
    </fieldset>
    <p id="install-status" role="status" data-messages="{escape(messages)}">{escape(t["status"]["loading"])}</p>
    <p id="firmware-release" hidden>
      {escape(t["version"])} <strong id="firmware-version"></strong> · <a id="firmware-source">{escape(t["source"])}</a>
    </p>
    <progress id="flash-progress" max="100" aria-label="{escape(t["progress"])}" hidden></progress>
    <button class="button primary" id="flash-button" type="button" disabled autocomplete="off">{escape(t["flash"])}</button>
    <noscript><p>{escape(t["javascript"])}</p></noscript>
    <p><a href="{repo_file("firmware", "docs/board-setup.md")}">{escape(t["setup"])}</a></p>
  </main>
</body>
</html>
'''


def guide_path(lang, slug):
    return f"{lang_path(lang)}setup/{slug}/"


def guide_links(lang):
    index = list(LANGUAGES).index(lang)
    return "".join(
        f'<a href="setup/{slug}/">{number}. {escape(title[index])}</a>'
        for number, (slug, (title, *_)) in enumerate(guides.GUIDES.items(), 1)
    )


def model_catalog(index):
    groups = []
    for key, (protocol, note) in guides.MODEL_INFO.items():
        links = []
        for brand, model, group, url in guides.MODELS:
            if key == group:
                links.append(f'<a data-model="{escape(model)}" href="{escape(url)}" rel="noreferrer">'
                             f'{escape(brand)} {escape(model)} ↗</a>')
        groups.append(f'<li><h3>{escape(protocol)}</h3><span>{escape(guides.UNTESTED[index])}</span>'
                      f'<div>{"".join(links)}</div><p>{escape(note[index])}</p></li>')
    return f'''<a class="button secondary" href="#setup">{guides.SETUP_LINK[index]} ↓</a>
      <h2 id="models">{escape(guides.MODEL_TITLE[index])}</h2>
      <p>{escape(guides.MODEL_NOTE[index])}</p>
      <ul class="model-catalog" aria-labelledby="models">{"".join(groups)}</ul>'''


def catalog_links(index, prefix):
    return " · ".join(
        f'<a href="{prefix}{slug}/">{escape(guides.GUIDES[slug][0][index])} →</a>'
        for slug in ("boards", "external-trackers")
    )


ENCLOSURES = ROOT.parent / "hardware" / "enclosures"
DOWNLOADS = (("3MF", ".3mf"), ("STL (ZIP)", "-stl.zip"), ("STEP (ZIP)", "-step.zip"))


def build_enclosures():
    target = PUBLIC / "enclosures"
    target.mkdir(exist_ok=True)
    for _, _, slug in BOARDS:
        source = ENCLOSURES / slug
        shutil.copyfile(source / f"{slug}.3mf", target / f"{slug}.3mf")
        for fmt in ("stl", "step"):
            with ZipFile(target / f"{slug}-{fmt}.zip", "w") as archive:
                for part in sorted(source.glob(f"*.{fmt}")):
                    archive.writestr(ZipInfo(f"{slug}-{part.name}"), part.read_bytes(), ZIP_DEFLATED)


def board_catalog(index, prefix):
    links = ("../../install/?board=tsim", "../../install/?board=tcall")
    cards = []
    for column, (model, revision, slug) in enumerate(BOARDS):
        photo = f"{slug}.png"
        heading = guides.ENCLOSURE_TITLE[index]
        title, detail = guides.BOARD_ADVICE[slug]
        advice = "board-advice gps-warning" if slug == "t-call-a7670e" else "board-advice"
        downloads = "".join(
            f'<a download href="{prefix}enclosures/{slug}{suffix}" '
            f'aria-label="{heading}, {model}, {label}">{label}</a>'
            for label, suffix in DOWNLOADS
        )
        specs = "".join(
            f"<div><dt>{escape(label[index])}</dt><dd>{escape(values[column][index])}</dd></div>"
            for label, *values in guides.BOARD_SPECS
        )
        cards.append(f'''<article>
          <a class="board-photo" href="{prefix}assets/{photo}">
            <img src="{prefix}assets/{photo}" alt="LILYGO {model}" width="1000" height="1000">
          </a>
          <p class="eyebrow">LILYGO · {revision}</p>
          <h2>{model}</h2>
          <p class="{advice}"><strong>{escape(title[index])}</strong> {escape(detail[index])}</p>
          <dl>{specs}</dl>
          <a class="button secondary" href="{links[column]}">{guides.BOARD_ACTION[index]} →</a>
          <div class="enclosure" id="{slug}">
            <h3>{heading}</h3>
            <p>{guides.ENCLOSURE_FIT[column][index]}</p>
            <div class="enclosure-links">{downloads}</div>
          </div>
        </article>''')
    return f'''<div class="board-catalog">{"".join(cards)}</div>
      <p>{guides.BOARD_PHOTOS[index]} © <a href="https://github.com/Xinyuan-LilyGO/LilyGo-Modem-Series/tree/main/images/product/png">Xinyuan-LilyGO</a>
      · <a href="{prefix}assets/LILYGO-LICENSE.txt">MIT</a></p>'''


def external_note(index, text, prefix):
    return f'''<aside class="external-note">
        <strong>{escape(guides.EXPERIMENTAL[index])}</strong>
        <p>{escape(text)}</p>
      </aside>
      <p class="catalog-links">{catalog_links(index, prefix)}</p>'''


def render_guide(lang, ui, slug):
    index = list(LANGUAGES).index(lang)
    title, summary, docs, steps = guides.GUIDES[slug]
    prefix = "../../" if lang == "en" else "../../../"
    alternates = []
    languages = []
    for key, name in LANGUAGES.items():
        path = guide_path(key, slug)
        alternates.append(f'<link rel="alternate" hreflang="{key}" href="{SITE}{path}">')
        current = ' aria-current="page"' if key == lang else ""
        languages.append(f'<a href="{prefix}{path}" lang="{key}" hreflang="{key}" aria-label="{name}"{current}>{key.upper()}</a>')
    navigation = []
    for number, (key, (label, *_)) in enumerate(guides.GUIDES.items(), 1):
        active = ' aria-current="step"' if key == slug else ""
        navigation.append(f'<a href="../{key}/"{active}>{number}. {escape(label[index])}</a>')
    if slug == "boards":
        intro = board_catalog(index, prefix)
    elif slug == "external-trackers":
        intro = model_catalog(index)
    else:
        intro = external_note(index, guides.RELATED[slug][index], "../")
    sections = []
    for number, (heading, text, code) in enumerate(steps, 1):
        snippet = f'<pre tabindex="0"><code>{escape(code)}</code></pre>' if code else ""
        sections.append(f'<section><h2>{number}. {escape(heading[index])}</h2><p>{escape(text[index])}</p>{snippet}</section>')
    next_index = list(guides.GUIDES).index(slug) + 1
    onward = f'<a class="button primary" href="../../">{guides.HOME[index]}</a>'
    if next_index < len(guides.GUIDES):
        following = list(guides.GUIDES)[next_index]
        label = guides.GUIDES[following][0][index]
        onward = f'<a class="button primary" href="../{following}/">{guides.NEXT[index]} · {escape(label)} →</a>'
    return f'''<!doctype html>
<html lang="{lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{escape(title[index])} | Spurenleser</title>
  <meta name="description" content="{escape(summary[index])}">
  <link rel="canonical" href="{SITE}{guide_path(lang, slug)}">
  {"".join(alternates)}<link rel="alternate" hreflang="x-default" href="{SITE}{guide_path('en', slug)}">
  <link rel="icon" href="{prefix}favicon.svg">
  <link rel="stylesheet" href="{prefix}style.css">
</head>
<body>
  <a class="skip" href="#main">{escape(ui["skip"])}</a>
  <header class="site-header"><div class="wrap header-inner">
    <a class="brand" href="../../"><img src="{prefix}favicon.svg" width="32" height="32" alt="">Spurenleser</a>
    <nav class="languages" aria-label="{escape(ui["language"])}">{"".join(languages)}</nav>
  </div></header>
  <div class="wrap guide">
    <nav aria-label="{guides.LABEL[index]}"><p class="eyebrow">{guides.LABEL[index]}</p>{"".join(navigation)}</nav>
    <main id="main" tabindex="-1">
      <h1>{escape(title[index])}</h1>
      <p class="lead">{escape(summary[index])}</p>
      {intro}
      <p><a href="{GITHUB}{docs}">{guides.SOURCE[index]} ↗</a></p>
      {f'<h2 id="setup">{guides.SETUP_LINK[index]}</h2>' if slug == "external-trackers" else ""}
      {"".join(sections)}
      {onward}
    </main>
  </div>
</body>
</html>
'''


def main():
    content = json.loads((ROOT / "content.json").read_text(encoding="utf-8"))
    if set(content) != set(LANGUAGES):
        raise ValueError("Expected translations for English, Russian, Ukrainian, and German")
    installer = json.loads((ROOT / "installer-content.json").read_text(encoding="utf-8"))
    pages = {}
    for lang in LANGUAGES:
        for slug in guides.GUIDES:
            pages[guide_path(lang, slug)] = render_guide(lang, content[lang]["ui"], slug)
        pages[lang_path(lang)] = render(lang, content[lang], installer[lang])
        pages[installer_path(lang)] = render_installer(lang, content[lang]["ui"], installer[lang])
    (PUBLIC / "assets").mkdir(parents=True, exist_ok=True)
    build_enclosures()
    for asset in BOARD_ASSETS:
        shutil.copyfile(ROOT / "assets" / asset, PUBLIC / "assets" / asset)
    for key in SHOTS:
        image = f"assets/{key}.png"
        shutil.copyfile(ROOT / image, PUBLIC / image)
    shutil.rmtree(PUBLIC / "demo", ignore_errors=True)
    shutil.copytree(ROOT / "demo", PUBLIC / "demo")
    for file in ("favicon.svg", "app.js", "style.css", "installer.js"):
        shutil.copyfile(ROOT / file, PUBLIC / file)
    for path, page in pages.items():
        dest = PUBLIC / path
        dest.mkdir(parents=True, exist_ok=True)
        (dest / "index.html").write_text(page, encoding="utf-8")
    (PUBLIC / ".nojekyll").touch()
    (PUBLIC / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE}sitemap.xml\n", encoding="utf-8")
    sitemap = ElementTree.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for path in pages:
        ElementTree.SubElement(ElementTree.SubElement(sitemap, "url"), "loc").text = SITE + path
    ElementTree.ElementTree(sitemap).write(PUBLIC / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    print("Built English, Russian, Ukrainian, and German pages in website/public/")


def app_installer(bundle):
    destination = ROOT.parent / "web-app/public/setup"
    if destination.exists():
        raise ValueError("Installer output already exists; use a clean generated output directory")
    for name in ("manifest.json", "manifest-install.json", "SHA256SUMS"):
        if not (bundle / name).is_file():
            raise ValueError(f"Missing public firmware bundle file: {name}")
    content = json.loads((ROOT / "content.json").read_text(encoding="utf-8"))
    installer = json.loads((ROOT / "installer-content.json").read_text(encoding="utf-8"))
    for lang in LANGUAGES:
        target = destination / installer_path(lang)
        target.mkdir(parents=True, exist_ok=True)
        page = render_installer(lang, content[lang]["ui"], installer[lang],
                                tcall=(bundle / "tcall/manifest.json").is_file())
        (target / "index.html").write_text(page, encoding="utf-8")
    for name in ("favicon.svg", "style.css"):
        shutil.copyfile(ROOT / name, destination / name)
    script = (ROOT / "installer.js").read_text(encoding="utf-8")
    script = script.replace('const firmwareSite = "https://spurenleser-tracker.github.io/firmware/";',
                            'const firmwareSite = new URL("./firmware/", import.meta.url).href;')
    (destination / "installer.js").write_text(script, encoding="utf-8")
    shutil.copytree(bundle, destination / "firmware")
    print("Prepared web-app/public/setup with the supplied public USB bundle")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app-installer", type=Path, help="Prepare the SPA installer from a public firmware bundle")
    arguments = parser.parse_args()
    if arguments.app_installer:
        app_installer(arguments.app_installer)
    else:
        main()
