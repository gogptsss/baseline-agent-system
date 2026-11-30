#!/usr/bin/env python3
"""Validate repository structure, canonical inputs, and binary file signatures."""

from __future__ import annotations

import filecmp
import os
import sys

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

import zipfile
from datetime import date
from pathlib import Path
from typing import Any, Iterator
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

try:
    import yaml
except ImportError as exc:
    print(f"[FAIL] 缺少 Python 依赖：{exc}；请先安装 requirements-docs.txt", file=sys.stderr)
    raise SystemExit(2) from exc


ROOT = Path(__file__).resolve().parent.parent
SITE_HOST = "gogptsss.github.io"
SITE_BASE_PATH = "/baseline-agent-system/"
REQUIRED_FILES = (
    ".gitattributes",
    ".mcp.json",
    "EVIDENCE-BAS-P001.md",
    "LICENSE",
    "README.md",
    "REPLICATION.md",
    "VERIFICATION.md",
    "VERSION.yaml",
    "package.json",
    "package-lock.json",
    "index.html",
    "docs/index.html",
    "docs/robots.txt",
    "docs/sitemap.xml",
    "mcp/MCP-GUIDE.md",
    "book/Baseline_Whitepaper.pdf",
    "book/Baseline_Bilingual_Ebook.pdf",
    "assets/baseline_50s_trailer.mp4",
    "assets/diagram_3layers_EN.png",
    "assets/social-preview.jpg",
    "templates/Baseline_7Day_Test_Checkin.xlsx",
    "templates/Baseline_3Layers_Template.xlsx",
    "templates/BASELINE_Sheets_Template.xlsx",
    "narration_EN.txt",
    "narration_CN.txt",
    "narration_EN.srt",
)
NARRATIONS = ("narration_EN.txt", "narration_CN.txt", "narration_EN.srt")
XLSX_FILES = (
    "templates/Baseline_7Day_Test_Checkin.xlsx",
    "templates/Baseline_3Layers_Template.xlsx",
    "templates/BASELINE_Sheets_Template.xlsx",
)
FORBIDDEN_OLD_PATHS = (
    "pages/index.html",
    "BASELINE-Sheets-Template.xlsx",
    "mcp/mcp.json",
    "docs/assets/baseline_45s_trailer.mp4",
    "assets/baseline_45s_trailer.mp4",
    "assets/social-preview.png",
)
PRUNED_DIRECTORIES = {
    ".git",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
    ".venv",
    "__pycache__",
    "node_modules",
    "venv",
}


class ValidationError(Exception):
    """An expected validation input error."""


def relative(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def iter_repo_files(*, include_dist: bool = True) -> Iterator[Path]:
    for current, directories, filenames in os.walk(ROOT):
        directories[:] = sorted(
            name
            for name in directories
            if name.casefold() not in PRUNED_DIRECTORIES
            and (include_dist or name.casefold() != "dist")
        )
        for name in sorted(filenames):
            path = Path(current) / name
            if path.is_file():
                yield path


def load_version() -> tuple[dict[str, Any], str]:
    path = ROOT / "VERSION.yaml"
    try:
        with path.open("r", encoding="utf-8") as handle:
            data = yaml.safe_load(handle)
    except (OSError, UnicodeError, yaml.YAMLError) as exc:
        raise ValidationError(f"无法解析 {relative(path)}：{exc}") from exc
    if not isinstance(data, dict):
        raise ValidationError("VERSION.yaml 顶层必须是映射")
    version = data.get("version")
    if version is None or isinstance(version, (bool, dict, list)) or not str(version).strip():
        raise ValidationError("VERSION.yaml 缺少有效 version")
    return data, str(version).strip()


def validate_version_schema(data: dict[str, Any], version: str) -> list[str]:
    problems: list[str] = []
    raw_date = data.get("date")
    try:
        date.fromisoformat(str(raw_date))
    except ValueError:
        problems.append(f"date 不是有效 ISO 日期：{raw_date!r}")

    components = data.get("components")
    if not isinstance(components, dict):
        return problems + ["components 必须是映射"]
    for key in ("whitepaper", "ebook", "trailer", "mcp_config", "site", "claim_registry"):
        value = components.get(key)
        if value is None or isinstance(value, (bool, dict, list)) or not str(value).strip():
            problems.append(f"components.{key} 必须是非空标量")
    if str(components.get("site", "")).strip() != version:
        problems.append(
            f"components.site={components.get('site')!r} 与唯一版本 version={version!r} 不一致"
        )
    templates = components.get("templates")
    if not isinstance(templates, dict):
        problems.append("components.templates 必须是映射")
    else:
        for key in ("seven_day_checkin", "three_layers", "sheets"):
            value = templates.get(key)
            if value is None or isinstance(value, (bool, dict, list)) or not str(value).strip():
                problems.append(f"components.templates.{key} 必须是非空标量")
    return problems


def validate_required_files() -> list[str]:
    problems: list[str] = []
    for name in REQUIRED_FILES:
        path = ROOT / name
        if not path.is_file():
            problems.append(f"{name} 不存在或不是文件")
            continue
        try:
            if path.stat().st_size == 0:
                problems.append(f"{name} 是空文件")
        except OSError as exc:
            problems.append(f"{name} 无法读取大小：{exc}")
    return problems


def validate_unique_sources() -> list[str]:
    problems: list[str] = []
    version_files = [
        relative(path)
        for path in iter_repo_files(include_dist=False)
        if path.name.casefold() in {"version.yaml", "version.yml"}
    ]
    if version_files != ["VERSION.yaml"]:
        problems.append(f"版本文件必须仅有 VERSION.yaml，实际：{version_files}")
    mcp_files = [
        relative(path)
        for path in iter_repo_files(include_dist=False)
        if path.name.casefold() == ".mcp.json"
    ]
    if mcp_files != [".mcp.json"]:
        problems.append(f"MCP 配置必须仅有根目录 .mcp.json，实际：{mcp_files}")
    return problems


def validate_narrations() -> list[str]:
    problems: list[str] = []
    for name in NARRATIONS:
        try:
            text = (ROOT / name).read_text(encoding="utf-8-sig")
        except (OSError, UnicodeError) as exc:
            problems.append(f"{name} 无法按 UTF-8 读取：{exc}")
            continue
        if not text.strip():
            problems.append(f"{name} 内容为空")
    return problems


def validate_old_paths() -> list[str]:
    forbidden = {name.casefold() for name in FORBIDDEN_OLD_PATHS}
    present = {
        name
        for name in FORBIDDEN_OLD_PATHS
        if (ROOT / name).exists() or (ROOT / name).is_symlink()
    }
    present.update(
        relative(path)
        for path in iter_repo_files()
        if relative(path).casefold() in forbidden
    )
    if present:
        return [f"已删除的旧路径/旧资产名仍存在：{', '.join(sorted(present))}"]
    return []


def validate_gitattributes() -> list[str]:
    path = ROOT / ".gitattributes"
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError) as exc:
        return [f".gitattributes 无法读取：{exc}"]
    attributes: dict[str, set[str]] = {}
    for raw_line in lines:
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        fields = line.split()
        if len(fields) >= 2:
            attributes.setdefault(fields[0].casefold(), set(fields[1:]))
    missing = [
        f"*.{extension} binary"
        for extension in ("pdf", "mp4", "xlsx")
        if "binary" not in attributes.get(f"*.{extension}", set())
    ]
    return [f".gitattributes 缺少规则：{', '.join(missing)}"] if missing else []


def validate_sitemap() -> list[str]:
    path = ROOT / "docs/sitemap.xml"
    try:
        tree = ET.parse(path)
    except (OSError, UnicodeError, ET.ParseError) as exc:
        return [f"docs/sitemap.xml 无法解析：{exc}"]
    locations = [
        (element.text or "").strip()
        for element in tree.iter()
        if element.tag.rsplit("}", 1)[-1] == "loc"
    ]
    if not locations:
        return ["docs/sitemap.xml 不包含任何 loc URL"]
    problems: list[str] = []
    for location in locations:
        try:
            parsed = urlsplit(location)
        except ValueError as exc:
            problems.append(f"sitemap URL 无效 {location!r}：{exc}")
            continue
        if (
            parsed.scheme.casefold() != "https"
            or parsed.netloc.casefold() != SITE_HOST
            or not parsed.path.startswith(SITE_BASE_PATH)
        ):
            problems.append(f"sitemap 包含非同源 URL：{location}")
    return problems


def validate_xlsx(path: Path) -> list[str]:
    label = relative(path)
    if not zipfile.is_zipfile(path):
        return [f"{label} 不是有效 ZIP/XLSX"]
    try:
        with zipfile.ZipFile(path) as archive:
            damaged = archive.testzip()
            names = set(archive.namelist())
    except (OSError, zipfile.BadZipFile, RuntimeError) as exc:
        return [f"{label} ZIP 校验失败：{exc}"]
    problems: list[str] = []
    if damaged is not None:
        problems.append(f"{label} ZIP 成员 CRC 损坏：{damaged}")
    required_members = {"[Content_Types].xml", "_rels/.rels", "xl/workbook.xml"}
    missing = sorted(required_members - names)
    if missing:
        problems.append(f"{label} 缺少 XLSX 核心成员：{', '.join(missing)}")
    return problems


def validate_dist_assets() -> tuple[list[str], int, bool]:
    if not (ROOT / "dist/index.html").is_file():
        return [], 0, False
    source_root = ROOT / "assets"
    output_root = ROOT / "dist/assets"
    problems: list[str] = []
    checked = 0
    for source in sorted(source_root.rglob("*")):
        if not source.is_file():
            continue
        checked += 1
        relative_asset = source.relative_to(source_root)
        target = output_root / relative_asset
        label = f"dist/assets/{relative_asset.as_posix()}"
        if not target.is_file():
            problems.append(f"{label} 缺失，assets/ 未完整合并")
            continue
        try:
            identical = filecmp.cmp(source, target, shallow=False)
        except OSError as exc:
            problems.append(f"{label} 无法与源资产比较：{exc}")
            continue
        if not identical:
            problems.append(f"{label} 与 assets/ 中的源文件内容不一致")
    if checked == 0:
        problems.append("assets/ 中没有可合并的文件")
    return problems, checked, True


def validate_media_magic() -> tuple[list[str], int]:
    problems: list[str] = []
    checked = 0
    for path in iter_repo_files():
        suffix = path.suffix.casefold()
        if suffix not in {".png", ".jpg", ".jpeg", ".mp4"}:
            continue
        checked += 1
        label = relative(path)
        try:
            with path.open("rb") as handle:
                header = handle.read(12)
        except OSError as exc:
            problems.append(f"{label} 无法读取文件头：{exc}")
            continue
        if suffix == ".png":
            valid = header.startswith(b"\x89PNG\r\n\x1a\n")
            actual = header[:8].hex(" ")
        elif suffix in {".jpg", ".jpeg"}:
            valid = header.startswith(b"\xff\xd8\xff")
            actual = header[:3].hex(" ")
        else:
            valid = len(header) >= 12 and header[4:8] == b"ftyp"
            actual = repr(header[4:8])
        if not valid:
            problems.append(f"{label} 文件魔数不正确：{actual}")
    if checked == 0:
        problems.append("未找到任何 PNG/JPG/MP4 文件进行魔数校验")
    return problems, checked


def run() -> int:
    errors: list[str] = []

    def record(ok: bool, label: str, problems: list[str] | None = None) -> None:
        if ok:
            print(f"[OK] {label}")
            return
        details = problems or []
        errors.extend(details)
        for problem in details:
            print(f"[FAIL] {label}: {problem}")

    try:
        data, version = load_version()
    except ValidationError as exc:
        print(f"[FAIL] {exc}")
        return 1

    record(True, f"VERSION.yaml 可解析，version={version}")
    version_problems = validate_version_schema(data, version)
    record(not version_problems, "版本结构", version_problems)
    unique_problems = validate_unique_sources()
    record(not unique_problems, "唯一版本源与 MCP 配置", unique_problems)
    required_problems = validate_required_files()
    record(not required_problems, "必需文件", required_problems)
    narration_problems = validate_narrations()
    record(not narration_problems, "旁白文件非空", narration_problems)
    old_path_problems = validate_old_paths()
    record(not old_path_problems, "旧路径与旧资产已删除", old_path_problems)
    gitattribute_problems = validate_gitattributes()
    record(not gitattribute_problems, ".gitattributes binary 规则", gitattribute_problems)
    sitemap_problems = validate_sitemap()
    record(not sitemap_problems, "sitemap 同源 URL", sitemap_problems)

    dist_asset_problems, dist_asset_count, dist_built = validate_dist_assets()
    if dist_built:
        record(
            not dist_asset_problems,
            f"dist/assets 合并一致性（{dist_asset_count} 个源资产）",
            dist_asset_problems,
        )
    else:
        print("[SKIP] dist/index.html 尚未构建，跳过 dist/assets 合并一致性检查")

    for name in XLSX_FILES:
        problems = validate_xlsx(ROOT / name)
        record(not problems, f"XLSX/ZIP：{name}", problems)

    media_problems, media_count = validate_media_magic()
    record(not media_problems, f"媒体文件魔数（{media_count} 个）", media_problems)

    if errors:
        print(f"[FAIL] 仓库验收失败：共 {len(errors)} 项")
        return 1
    print("[PASS] 仓库验收通过")
    return 0


def main() -> int:
    try:
        return run()
    except Exception as exc:
        print(f"[FAIL] 仓库验收发生未预期错误：{exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
