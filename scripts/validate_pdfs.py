#!/usr/bin/env python3
"""Validate the two published PDFs against VERSION.yaml and the PDF contract."""

from __future__ import annotations

import hashlib
import re
import sys

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

from dataclasses import dataclass
from pathlib import Path
from typing import Any

try:
    import pymupdf
    import yaml
except ImportError as exc:
    print(f"[FAIL] 缺少 Python 依赖：{exc}；请先安装 requirements-docs.txt", file=sys.stderr)
    raise SystemExit(2) from exc


ROOT = Path(__file__).resolve().parent.parent
PDF_SPECS = (
    ("whitepaper", ROOT / Path("book/Baseline_Whitepaper.pdf")),
    ("ebook", ROOT / Path("book/Baseline_Bilingual_Ebook.pdf")),
)
CJK_FONT_MARKERS = (
    "cjk",
    "sourcehan",
    "source han",
    "notosanscjk",
    "notosercjk",
    "notosanssc",
    "notosansjp",
    "notosanskr",
    "notosanhc",
    "notosanstc",
    "stsong",
    "msung",
    "msmincho",
    "simsun",
    "nsimsun",
    "simhei",
    "simfang",
    "simkai",
    "simli",
    "yahei",
    "pingfang",
    "heiti",
    "songti",
    "kaiti",
    "fangsong",
    "wenquanyi",
    "droidsansfallback",
    "unifont",
    "uming",
    "ukai",
    "ipaex",
    "takao",
    "nanum",
    "batang",
    "malgun",
    "jhenghei",
    "mingliu",
    "hanazono",
    "sazanami",
    "arphic",
)


class ValidationError(Exception):
    """An expected validation input error."""


@dataclass
class FontInfo:
    name: str
    embedded: bool | None


@dataclass
class PdfResult:
    text: str | None
    extraction_ok: bool


def relative(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def load_expected_versions() -> dict[str, str]:
    path = ROOT / "VERSION.yaml"
    try:
        with path.open("r", encoding="utf-8") as handle:
            data = yaml.safe_load(handle)
    except (OSError, UnicodeError, yaml.YAMLError) as exc:
        raise ValidationError(f"无法解析 {relative(path)}：{exc}") from exc

    if not isinstance(data, dict) or not isinstance(data.get("components"), dict):
        raise ValidationError("VERSION.yaml 必须包含 components 映射")
    components = data["components"]
    expected: dict[str, str] = {}
    for key, _ in PDF_SPECS:
        value: Any = components.get(key)
        if value is None or isinstance(value, (bool, dict, list)):
            raise ValidationError(f"VERSION.yaml components.{key} 必须是非空版本标量")
        text = str(value).strip()
        if not re.fullmatch(r"[vV]?\d+(?:\.\d+)*(?:[-+][0-9A-Za-z.-]+)?", text):
            raise ValidationError(f"VERSION.yaml components.{key} 版本格式无效：{text!r}")
        expected[key] = text.removeprefix("v").removeprefix("V")
    return expected


def version_pattern(expected: str) -> re.Pattern[str]:
    return re.compile(
        rf"(?<![A-Za-z0-9.])[vV]?{re.escape(expected)}"
        rf"(?![A-Za-z0-9]|\.[0-9]|[-+][0-9A-Za-z])"
    )


def has_expected_version(text: str, expected: str) -> bool:
    return version_pattern(expected).search(text) is not None


def font_without_subset(name: str) -> str:
    return name.split("+", 1)[-1]


def is_cjk_font(name: str) -> bool:
    folded = font_without_subset(name).casefold()
    return any(marker in folded for marker in CJK_FONT_MARKERS)


def inspect_fonts(document: pymupdf.Document) -> tuple[list[FontInfo], list[str]]:
    fonts: dict[int, FontInfo] = {}
    errors: list[str] = []
    for page_number, page in enumerate(document, start=1):
        try:
            entries = page.get_fonts(full=True)
        except Exception as exc:
            errors.append(f"第 {page_number} 页字体枚举失败：{exc}")
            continue
        for entry in entries:
            try:
                xref = int(entry[0])
                name = str(entry[3]) if len(entry) > 3 else "<unknown>"
            except (IndexError, TypeError, ValueError) as exc:
                errors.append(f"第 {page_number} 页字体记录无效：{exc}")
                continue
            fonts.setdefault(xref, FontInfo(name=name, embedded=None))

    for xref, font in fonts.items():
        try:
            _basename, _extension, _font_type, content = document.extract_font(xref)
            font.embedded = bool(content)
        except Exception as exc:
            errors.append(f"字体 {font.name}（xref={xref}）嵌入状态检查失败：{exc}")
    return list(fonts.values()), errors


def font_summary(fonts: list[FontInfo]) -> str:
    if not fonts:
        return "无"
    states = {True: "embedded", False: "not-embedded", None: "unknown"}
    return ", ".join(f"{font.name}[{states[font.embedded]}]" for font in fonts)


def validate_pdf(
    path: Path, expected: str
) -> tuple[PdfResult | None, int]:
    errors: list[str] = []
    label = relative(path)
    print(f"[INFO] 检查 {label}，期望版本 {expected}")
    try:
        document = pymupdf.open(str(path))
    except Exception as exc:
        print(f"[FAIL] {label}: 无法打开或解析 PDF：{exc}")
        return None, 1

    with document:
        try:
            page_count = int(document.page_count)
            repaired = bool(document.is_repaired)
            needs_pass = bool(document.needs_pass)
            metadata = document.metadata or {}
            title = str(metadata.get("title") or "")
        except Exception as exc:
            print(f"[FAIL] {label}: 读取 PDF 元数据失败：{exc}")
            return None, 1

        try:
            fonts, font_errors = inspect_fonts(document)
        except Exception as exc:
            fonts = []
            font_errors = [f"字体枚举失败：{exc}"]
        errors.extend(font_errors)
        extraction_ok = True
        page_texts: list[str] = []
        if page_count > 0 and not needs_pass:
            for page_number, page in enumerate(document, start=1):
                try:
                    page_texts.append(page.get_text("text"))
                except Exception as exc:
                    extraction_ok = False
                    page_texts.append("")
                    errors.append(f"第 {page_number} 页文本提取失败：{exc}")
        else:
            extraction_ok = False
        text = "\n".join(page_texts)
        title_matches = has_expected_version(title, expected)
        body_matches = extraction_ok and has_expected_version(text, expected)

        print(
            f"[INFO] {label}: pages={page_count}, text_chars={len(text)}, "
            f"is_repaired={repaired}, needs_pass={needs_pass}"
        )
        print(f"[INFO] {label}: title={title!r}")
        print(
            f"[INFO] {label}: version={expected}, "
            f"title_match={title_matches}, body_match={body_matches}"
        )
        print(f"[INFO] {label}: fonts={font_summary(fonts)}")

        if repaired:
            errors.append("PyMuPDF 报告 is_repaired=True（PDF 需要修复）")
        if needs_pass:
            errors.append("PDF 已加密并需要口令，无法完成文本验收")
        if page_count <= 0:
            errors.append(f"页数必须为正数，实际为 {page_count}")
        if not extraction_ok and not needs_pass and page_count > 0:
            errors.append("至少一页文本无法提取")
        if not text.strip():
            errors.append("提取文本为空")
        else:
            if "定锚" not in text:
                errors.append("提取文本缺少中文“定锚”")
            if "基线" not in text:
                errors.append("提取文本缺少中文“基线”")
        if not title:
            errors.append("PDF 元数据 title 为空")
        elif not title_matches:
            errors.append(f"PDF 元数据 title 未包含期望版本 {expected}")
        if not body_matches:
            errors.append(f"PDF 正文未包含期望版本 {expected}，或正文无法完整提取")

        if any("zapfdingbats" in font.name.casefold() for font in fonts):
            errors.append("字体仍包含 ZapfDingbats")
        embedded_cjk = [font.name for font in fonts if font.embedded and is_cjk_font(font.name)]
        if not embedded_cjk:
            errors.append("未发现嵌入的 CJK 字体")
        else:
            print(f"[INFO] {label}: embedded_cjk={', '.join(embedded_cjk)}")

    for message in errors:
        print(f"[FAIL] {label}: {message}")
    result = PdfResult(text=text, extraction_ok=extraction_ok)
    return result, len(errors)


def main() -> int:
    try:
        expected_versions = load_expected_versions()
    except ValidationError as exc:
        print(f"[FAIL] {exc}")
        return 1

    results: list[PdfResult | None] = []
    error_count = 0
    for key, path in PDF_SPECS:
        result, errors = validate_pdf(path, expected_versions[key])
        results.append(result)
        error_count += errors

    if all(result is not None and result.extraction_ok for result in results):
        first = results[0]
        second = results[1]
        assert first is not None and first.text is not None
        assert second is not None and second.text is not None
        if first.text == second.text:
            digest = hashlib.sha256(first.text.encode("utf-8")).hexdigest()[:12]
            print(f"[FAIL] 两份 PDF 的提取文本完全相同（sha256={digest}）")
            error_count += 1

    if error_count:
        print(f"[FAIL] PDF 验收失败：共 {error_count} 项")
        return 1
    print("[PASS] PDF 验收通过：2 份 PDF 均满足契约")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
