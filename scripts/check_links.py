#!/usr/bin/env python3
"""Check local href/src targets in docs and dist without requesting external URLs."""

from __future__ import annotations

import argparse
import sys

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class LinkReference:
    source: str
    line: int
    attribute: str
    value: str


class LinkParser(HTMLParser):
    def __init__(self, source: str) -> None:
        super().__init__(convert_charrefs=True)
        self.source = source
        self.references: list[LinkReference] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        line, _column = self.getpos()
        for attribute, value in attrs:
            if attribute.casefold() in {"href", "src"} and value is not None:
                cleaned = value.strip()
                if cleaned:
                    self.references.append(
                        LinkReference(self.source, line, attribute, cleaned)
                    )


def parse_html(path: Path) -> list[LinkReference]:
    source = path.relative_to(ROOT).as_posix()
    try:
        text = path.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeError) as exc:
        raise ValueError(f"无法读取 {source}：{exc}") from exc
    parser = LinkParser(source)
    try:
        parser.feed(text)
        parser.close()
    except Exception as exc:
        raise ValueError(f"无法解析 {source}：{exc}") from exc
    return parser.references


def check_source(source: Path, web_root: Path) -> tuple[list[str], int, int, set[tuple[str, str]]]:
    errors: list[str] = []
    external: set[tuple[str, str]] = set()
    ignored = 0
    try:
        references = parse_html(source)
    except ValueError as exc:
        return [str(exc)], 0, 0, external

    source_label = source.relative_to(ROOT).as_posix()
    local_count = 0
    for reference in references:
        value = reference.value
        location = f"{reference.source}:{reference.line} {reference.attribute}={value!r}"
        try:
            parsed = urlsplit(value)
        except ValueError as exc:
            errors.append(f"{location}：URL 解析失败：{exc}")
            continue

        scheme = parsed.scheme.casefold()
        if scheme in {"http", "https"} or (not scheme and parsed.netloc):
            if scheme in {"http", "https"} and not parsed.netloc:
                errors.append(f"{location}：外部 HTTP(S) URL 缺少主机")
            else:
                external.add((reference.source, value))
            continue
        if scheme or parsed.netloc:
            ignored += 1
            continue

        raw_path = unquote(parsed.path)
        if not raw_path:
            continue
        if "\x00" in raw_path:
            errors.append(f"{location}：本地路径包含空字符")
            continue
        local_count += 1
        if raw_path.startswith("/"):
            target = web_root / raw_path.lstrip("/")
        else:
            target = source.parent / raw_path
        try:
            resolved = target.resolve()
            if not resolved.is_relative_to(ROOT):
                errors.append(f"{location}：本地链接越出仓库根目录")
            elif not resolved.is_file():
                errors.append(
                    f"{location}：目标不是存在的文件（{resolved.relative_to(ROOT).as_posix()}）"
                )
        except (OSError, RuntimeError, ValueError) as exc:
            errors.append(f"{location}：无法解析本地目标：{exc}")

    return errors, local_count, ignored, external


def main() -> int:
    parser = argparse.ArgumentParser(
        description="检查 docs/index.html 与 dist/index.html 的本地 href/src；外部 URL 仅记录。"
    )
    parser.add_argument(
        "--skip-dist",
        action="store_true",
        help="跳过 dist/index.html，用于前端尚未构建时。",
    )
    args = parser.parse_args()

    sources: list[tuple[Path, Path]] = [(ROOT / "docs/index.html", ROOT)]
    if args.skip_dist:
        print("[INFO] 按 --skip-dist 跳过 dist/index.html")
    else:
        sources.append((ROOT / "dist/index.html", ROOT / "dist"))

    errors: list[str] = []
    external: set[tuple[str, str]] = set()
    total_local = 0
    total_ignored = 0
    for source, web_root in sources:
        if not source.is_file():
            errors.append(f"缺少待检查 HTML：{source.relative_to(ROOT).as_posix()}")
            continue
        source_errors, local_count, ignored, source_external = check_source(source, web_root)
        errors.extend(source_errors)
        external.update(source_external)
        total_local += local_count
        total_ignored += ignored
        print(
            f"[INFO] {source.relative_to(ROOT).as_posix()}: "
            f"本地引用={local_count}, 外部引用={len(source_external)}, 其他协议={ignored}"
        )

    for source, value in sorted(external):
        print(f"[EXTERNAL] {source}: {value}（仅记录，未请求）")
    for error in errors:
        print(f"[FAIL] {error}")
    if errors:
        print(f"[FAIL] 链接验收失败：共 {len(errors)} 项")
        return 1
    print(
        f"[PASS] 链接验收通过：检查 {total_local} 个本地引用，"
        f"忽略 {total_ignored} 个非 HTTP(S) 协议引用；未请求任何外部 URL"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
