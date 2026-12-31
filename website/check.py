"""Check the generated site without a browser or a network connection."""
from html.parser import HTMLParser
from html import escape
from pathlib import Path
import struct
from zipfile import ZipFile
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree

from guides import BOARD_ADVICE, GUIDES, MODELS, UNTESTED
from build import (BOARD_ASSETS, BOARDS, DOWNLOADS, ENCLOSURES, LANGUAGES, PUBLIC,
                   SECTIONS, SHOTS, SITE, guide_path, installer_path, lang_path)


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.tags = []
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    def find(self, tag):
        return [attrs for name, attrs in self.tags if name == tag]


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify_local_reference(page, tag, attrs, key, ids):
    source = attrs[key]
    url = urlsplit(source)
    resource = tag in {"img", "script", "link"} and attrs.get("rel") not in {"alternate", "canonical"}
    if url.scheme or url.netloc:
        check(not resource and url.scheme == "https", f"{page}: unexpected external resource {source}")
        return
    check(not url.path.startswith("/"), f"{page}: link would leave the Pages project base: {source}")
    target = (page.parent / unquote(url.path)).resolve() if url.path else page
    check(target.is_relative_to(PUBLIC) and target.exists(), f"{page}: missing asset or page: {source}")
    if target.is_dir():
        check((target / "index.html").is_file(), f"{page}: missing index for {source}")
    if not url.path and url.fragment:
        check(url.fragment in ids, f"{page}: missing anchor {source}")
    if tag == "img":
        with target.open("rb") as image:
            header = image.read(24)
        if header.startswith(b"\x89PNG\r\n\x1a\n"):
            size = tuple(int(attrs[key]) for key in ("width", "height"))
            check(size == struct.unpack(">II", header[16:24]), f"{page}: wrong image dimensions for {source}")


def verify_page(lang, path, *, installer=False, guide=None):
    page = Page(path)
    check(page.find("html") == [{"lang": lang}], f"{path}: incorrect page language")
    check(len(page.find("h1")) == 1, f"{path}: expected one primary heading")
    ids = [attrs["id"] for _, attrs in page.tags if "id" in attrs]
    check(len(set(ids)) == len(ids), f"{path}: duplicate ids")
    if guide:
        if guide == "external-trackers":
            current = next(i for i, (_, attrs) in enumerate(page.tags) if attrs.get("aria-current") == "step")
            check(page.tags[current - 1][1].get("href") == "../boards/",
                  f"{path}: expected boards immediately before external trackers in sidebar")
            models = [a["data-model"] for a in page.find("a") if "data-model" in a]
            check(len(set(models)) == len(MODELS) and sorted(models) == sorted(m[1] for m in MODELS),
                  f"{path}: missing or duplicate tracker model")
            check(UNTESTED[list(LANGUAGES).index(lang)] in path.read_text(encoding="utf-8"),
                  f"{path}: missing hardware test status")
        if guide == "boards":
            images = [a for a in page.find("img") if "/assets/" in a["src"]]
            check([a["src"].split("/")[-1] for a in images] == ["t-sim7000g.png", "t-call-a7670e.png"]
                  and all(a.get("alt") for a in images), f"{path}: missing board photos")
            cards = path.read_text(encoding="utf-8").split("<article>")[1:]
            index = list(LANGUAGES).index(lang)
            for card, (model, _, slug) in zip(cards, BOARDS, strict=True):
                title, detail = BOARD_ADVICE[slug]
                check(f"<h2>{model}</h2>" in card and f"<strong>{escape(title[index])}</strong> {escape(detail[index])}" in card,
                      f"{path}: missing or misplaced advice for {model}")
            actions = [a["href"] for a in page.find("a") if a.get("class") == "button secondary"]
            check(actions == ["../../install/?board=tsim", "../../install/?board=tcall"],
                  f"{path}: wrong board installation links")
            downloads = [a for a in page.find("a") if "download" in a]
            prefix = "../../" if lang == "en" else "../../../"
            expected = [f"{prefix}enclosures/{slug}{suffix}"
                        for _, _, slug in BOARDS for _, suffix in DOWNLOADS]
            check([a["href"] for a in downloads] == expected, f"{path}: wrong enclosure downloads")
        steps = GUIDES[guide][3]
        sections = path.read_text(encoding="utf-8").split("<section>")[1:]
        index = list(LANGUAGES).index(lang)
        for number, (section, (heading, text, code)) in enumerate(zip(sections, steps, strict=True), 1):
            body = section.split("</section>", 1)[0]
            check(heading[index].strip() and f"<h2>{number}. {escape(heading[index])}</h2>" in body,
                  f"{path}: missing heading {number}")
            check(text[index].strip() and f"<p>{escape(text[index])}</p>" in body,
                  f"{path}: missing instructions {number}")
            if code:
                check(f"<code>{escape(code)}</code>" in body, f"{path}: missing commands {number}")
        links = [a["href"] for a in page.find("a") if a.get("aria-current") == "step"]
        check(links == [f"../{guide}/"], f"{path}: wrong step")
    elif installer:
        verify_installer(path, page, ids)
    else:
        verify_landing(lang, path, page, ids)
    for tag, attrs in page.tags:
        for key in ("href", "src"):
            if key in attrs:
                verify_local_reference(path, tag, attrs, key, ids)
    lang_url = installer_path if installer else lang_path
    if guide:
        lang_url = lambda key: guide_path(key, guide)
    links = page.find("link")
    canonical = [attrs["href"] for attrs in links if attrs["rel"] == "canonical"]
    check(canonical == [SITE + lang_url(lang)], f"{path}: incorrect canonical")
    alternates = {attrs["hreflang"]: attrs["href"] for attrs in links if attrs["rel"] == "alternate"}
    expected = {key: SITE + lang_url(key) for key in LANGUAGES}
    check(alternates == expected | {"x-default": SITE + lang_url("en")}, f"{path}: incorrect language alternates")
    current = [attrs["hreflang"] for attrs in page.find("a") if attrs.get("aria-current") == "page"]
    check(current == [lang], f"{path}: incorrect current language")


def verify_installer(path, page, ids):
    check(set(("install-options", "board", "board-confirmed", "flash-button", "install-status")).issubset(ids),
          f"{path}: missing installer controls")
    check([item["value"] for item in page.find("option")] == ["", "tsim", "tcall"],
          f"{path}: wrong board options")
    check(all("checked" not in attrs for attrs in page.find("input")), f"{path}: preselected installer option")
    buttons = page.find("button")
    check(len(buttons) == 1 and "disabled" in buttons[0], f"{path}: installer must start disabled")
    scripts = page.find("script")
    check(len(scripts) == 1 and scripts[0].get("type") == "module"
          and scripts[0]["src"].endswith("/installer.js"), f"{path}: incorrect installer module")


def verify_landing(lang, path, page, ids):
    check(len(page.find("dialog")) == 1, f"{path}: expected one screenshot dialog")
    check(set(SECTIONS).issubset(ids), f"{path}: missing required sections")
    check(any(attrs.get("href") == "install/" for attrs in page.find("a")),
          f"{path}: missing installer link for {lang}")
    check({f"setup/{slug}/" for slug in GUIDES}.issubset({a["href"] for a in page.find("a")}),
          f"{path}: missing guide links")
    screenshots = [attrs for attrs in page.find("img") if "/assets/" in attrs.get("src", "")]
    check(len(screenshots) == len(SHOTS) + 1, f"{path}: missing screenshot")
    check(all(attrs.get("alt", "").strip() for attrs in screenshots), f"{path}: missing screenshot alt text")
    zoom = [attrs for attrs in page.find("a") if attrs.get("class") == "shot-link"]
    check([attrs["href"] for attrs in zoom] == [attrs["src"] for attrs in screenshots],
          f"{path}: screenshot links must work without JavaScript")
    check(all(attrs.get("aria-label", "").strip() for attrs in zoom), f"{path}: missing screenshot link name")


def main():
    expected = {".nojekyll", "app.js", "installer.js", "favicon.svg", "robots.txt", "sitemap.xml", "style.css"}
    paths = {path(lang) for path in (lang_path, installer_path) for lang in LANGUAGES}
    paths.update(guide_path(lang, slug) for lang in LANGUAGES for slug in GUIDES)
    expected.update(f"{path}index.html" for path in paths)
    expected.update(f"assets/{key}.png" for key in SHOTS)
    expected.update(f"assets/{name}" for name in BOARD_ASSETS)
    for _, _, slug in BOARDS:
        expected.update(f"enclosures/{slug}{suffix}" for _, suffix in DOWNLOADS)
        source = ENCLOSURES / slug
        target = PUBLIC / "enclosures"
        model = f"{slug}.3mf"
        check((target / model).read_bytes() == (source / model).read_bytes(), f"Wrong file: {model}")
        with ZipFile(target / model) as archive:
            root = ElementTree.fromstring(archive.read("3D/3dmodel.model"))
            check(len(root.findall(".//{*}item")) == 2, f"{model}: expected both halves")
        for fmt in ("stl", "step"):
            with ZipFile(target / f"{slug}-{fmt}.zip") as archive:
                parts = sorted(source.glob(f"*.{fmt}"))
                check(len(parts) == len(archive.namelist()) == 2, f"{slug}: expected two {fmt} files")
                for part in parts:
                    check(archive.read(f"{slug}-{part.name}") == part.read_bytes(), f"Wrong part: {part}")
    demo = PUBLIC.parent / "demo"
    expected.update(f"demo/{path.relative_to(demo).as_posix()}" for path in demo.rglob("*") if path.is_file())
    check("demo/index.html" in expected, "Missing web demo build")
    public = list(PUBLIC.rglob("*"))
    check(not any(path.is_symlink() for path in public), "Unexpected symlink in the generated site")
    actual = {path.relative_to(PUBLIC).as_posix() for path in public if path.is_file()}
    check(actual == expected, f"Unexpected or missing output paths: {sorted(actual ^ expected)}")
    for lang in LANGUAGES:
        for slug in GUIDES:
            verify_page(lang, PUBLIC / guide_path(lang, slug) / "index.html", guide=slug)
        verify_page(lang, PUBLIC / lang_path(lang) / "index.html")
        verify_page(lang, PUBLIC / installer_path(lang) / "index.html", installer=True)
    sitemap = ElementTree.parse(PUBLIC / "sitemap.xml").getroot()
    found = {item.text for item in sitemap.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")}
    check(found == {SITE + path for path in paths}, "Incorrect sitemap URL list")
    check(f"Sitemap: {SITE}sitemap.xml" in (PUBLIC / "robots.txt").read_text(encoding="utf-8"),
          "Missing sitemap in robots.txt")
    print(f"Validated {len(paths)} pages, local links, screenshots, and language metadata")


if __name__ == "__main__":
    main()
