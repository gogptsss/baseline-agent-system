#!/usr/bin/env python3
"""Regenerate the two-page BAS books from VERSION.yaml."""

from __future__ import annotations

import argparse
import os
from pathlib import Path

import yaml
from reportlab import rl_config
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
FONT_NAME = "BAS-CJK"
INK = colors.HexColor("#172033")
MUTED = colors.HexColor("#526077")
ACCENT = colors.HexColor("#2563EB")
PALE = colors.HexColor("#EEF4FF")
RULE = colors.HexColor("#D9E2F1")


def load_version() -> dict:
    with (ROOT / "VERSION.yaml").open(encoding="utf-8") as handle:
        return yaml.safe_load(handle)


def find_font(explicit: str | None) -> Path:
    candidates = []
    if explicit:
        candidates.append(Path(explicit).expanduser())
    if os.environ.get("BAS_CJK_FONT"):
        candidates.append(Path(os.environ["BAS_CJK_FONT"]).expanduser())
    candidates.extend(
        [
            Path("C:/Windows/Fonts/simhei.ttf"),
            Path("C:/Windows/Fonts/msyh.ttc"),
            Path("/System/Library/Fonts/PingFang.ttc"),
            Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
            Path("/usr/share/fonts/opentype/noto/NotoSansCJKsc-Regular.otf"),
        ]
    )
    for candidate in candidates:
        if candidate.is_file() and candidate.suffix.lower() in {".ttf", ".otf"}:
            return candidate.resolve()
    raise SystemExit(
        "No embeddable CJK font found. Pass --font /path/to/font.ttf or set BAS_CJK_FONT."
    )


def styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    result = {
        "title": ParagraphStyle(
            "title",
            parent=base["Title"],
            fontName=FONT_NAME,
            fontSize=22,
            leading=27,
            textColor=INK,
            alignment=TA_LEFT,
            spaceAfter=5,
            wordWrap="CJK",
        ),
        "subtitle": ParagraphStyle(
            "subtitle",
            parent=base["Normal"],
            fontName=FONT_NAME,
            fontSize=10.5,
            leading=15,
            textColor=ACCENT,
            spaceAfter=8,
            wordWrap="CJK",
        ),
        "meta": ParagraphStyle(
            "meta",
            parent=base["Normal"],
            fontName=FONT_NAME,
            fontSize=8,
            leading=11,
            textColor=MUTED,
            wordWrap="CJK",
        ),
        "chapter": ParagraphStyle(
            "chapter",
            parent=base["Heading2"],
            fontName=FONT_NAME,
            fontSize=11.5,
            leading=14,
            textColor=INK,
            spaceBefore=7,
            spaceAfter=3,
            wordWrap="CJK",
        ),
        "body": ParagraphStyle(
            "body",
            parent=base["BodyText"],
            fontName=FONT_NAME,
            fontSize=8.5,
            leading=12.2,
            textColor=INK,
            spaceAfter=4,
            wordWrap="CJK",
        ),
        "small": ParagraphStyle(
            "small",
            parent=base["BodyText"],
            fontName=FONT_NAME,
            fontSize=7.5,
            leading=10.5,
            textColor=MUTED,
            wordWrap="CJK",
        ),
        "callout": ParagraphStyle(
            "callout",
            parent=base["BodyText"],
            fontName=FONT_NAME,
            fontSize=8.2,
            leading=11.8,
            textColor=INK,
            wordWrap="CJK",
        ),
        "table_head": ParagraphStyle(
            "table_head",
            parent=base["BodyText"],
            fontName=FONT_NAME,
            fontSize=8,
            leading=11,
            textColor=colors.white,
            wordWrap="CJK",
        ),
    }
    return result


def p(text: str, style: str, s: dict[str, ParagraphStyle]) -> Paragraph:
    return Paragraph(text, s[style])


def callout(text: str, s: dict[str, ParagraphStyle], width: float) -> Table:
    table = Table([[p(text, "callout", s)]], colWidths=[width])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), PALE),
                ("BOX", (0, 0), (-1, -1), 0.6, RULE),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    return table


def bilingual_block(
    number: str,
    title_en: str,
    title_zh: str,
    text_en: str,
    text_zh: str,
    s: dict[str, ParagraphStyle],
    width: float,
) -> KeepTogether:
    cells = [
        p(text_en, "body", s),
        p(text_zh, "body", s),
    ]
    table = Table([cells], colWidths=[width / 2, width / 2])
    table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (0, -1), 0),
                ("RIGHTPADDING", (0, 0), (0, -1), 8),
                ("LEFTPADDING", (1, 0), (1, -1), 8),
                ("RIGHTPADDING", (1, 0), (1, -1), 0),
                ("LINEBEFORE", (1, 0), (1, -1), 0.5, RULE),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    return KeepTogether(
        [
            p(f"{number} · {title_en} / {title_zh}", "chapter", s),
            table,
        ]
    )


def title_block(
    title: str,
    subtitle: str,
    version: dict,
    kind: str,
    s: dict[str, ParagraphStyle],
    width: float,
) -> list:
    version_text = (
        f"BAS v{version['version']} · {kind} v{version['components'][kind]} · "
        f"{version['date']}"
    )
    return [
        p(title, "title", s),
        p(subtitle, "subtitle", s),
        p(version_text, "meta", s),
        Spacer(1, 4),
    ]


def footer(canvas, doc, version: dict, label: str) -> None:
    canvas.saveState()
    canvas.setStrokeColor(RULE)
    canvas.setLineWidth(0.5)
    canvas.line(18 * mm, 16 * mm, A4[0] - 18 * mm, 16 * mm)
    canvas.setFont(FONT_NAME, 7)
    canvas.setFillColor(MUTED)
    canvas.drawString(
        18 * mm,
        11 * mm,
        f"BAS v{version['version']} · {label} v{version['components'][label]} · "
        f"{version['date']}",
    )
    canvas.drawRightString(A4[0] - 18 * mm, 11 * mm, f"{doc.page} / 2")
    canvas.restoreState()


def whitepaper_story(version: dict, s: dict[str, ParagraphStyle], width: float) -> list:
    story = title_block(
        "Baseline Agent System / 定锚系统",
        "Concept Whitepaper / 概念白皮书",
        version,
        "whitepaper",
        s,
        width,
    )
    story.extend(
        [
            callout(
                "<b>Scope / 边界</b> · BAS is a browser-side concept demo and governance template. "
                "It does not connect to or control a live Agent, model, external tool, or organization workflow. "
                "Interactive outputs are illustrative, not empirical results. / BAS 是浏览器端概念演示与治理模板，"
                "不连接或控制真实 Agent、模型、外部工具或组织流程；交互输出仅为示意，不是实证结果。",
                s,
                width,
            ),
            p("1 · The idea / 核心命题", "chapter", s),
            p(
                "A useful prompt is an event; a usable baseline is a repeatable system. BAS defines "
                "<b>RETUNABILITY = RETURNABILITY + TUNABILITY</b>: return to a known baseline, tune one "
                "point, and re-enter without resetting everything. / 一次好提示词是事件，可复用的基线是系统。"
                "可再调 = 可回返 + 可调参：回到基线，微调一点，再进入，而不是推倒重来。",
                "body",
                s,
            ),
            p("2 · Four operating principles / 四项操作原则", "chapter", s),
            p(
                "<b>Consistency / 一致性</b> — use fixed inputs, templates and checks. "
                "<b>Reversibility / 可逆性</b> — preserve a return path before changing state. "
                "<b>Retunability / 可再调性</b> — make small parameter changes without rebuilding. "
                "<b>Zero Reset / 零重置</b> — failed attempts return to baseline rather than erase history. / "
                "固定输入与检查；先保留回返路径；小步调参；失败后回到基线并保留记录。",
                "body",
                s,
            ),
            p("3 · Personal baseline / 个人基线", "chapter", s),
            p(
                "Record three recurring tasks. For each, fix the claim ID, prompt or instruction, output "
                "format and checklist. Rate the outcome from 1 (no action) to 5 (done and improved), while "
                "tracking verification evidence separately. Tune at most one point per day. / "
                "选择三个重复任务，固定 Claim ID、提示词或指令、输出格式与检查清单。结果记 1–5 分，"
                "证据另行记录；每天最多微调一点。",
                "body",
                s,
            ),
            p("4 · Team baseline / 团队基线", "chapter", s),
            p(
                "Keep a common claim registry with statuses <b>Draft / Under Test / Survived / Falsified</b>. "
                "A shared layer standardizes definitions and tests; a personal layer permits bounded tuning. "
                "If a test fails, mark or remove the claim—do not defend it by rhetoric. / "
                "共用 Claim 登记表，状态为草稿、测试中、幸存、已证伪。共享层统一定义与测试，个人层允许有界微调；"
                "未通过阈值就标记或移除，不用辩护代替证据。",
                "body",
                s,
            ),
            PageBreak(),
            p("5 · Organization baseline / 组织基线", "chapter", s),
            p(
                "Use <b>VERSION.yaml</b> as the single version source. Keep templates, version history and "
                "review decisions together. Meaning Intelligence canon supplies the three-layer model; the "
                "BAS package version does not replace it. / 以 VERSION.yaml 为唯一版本源，统一管理模板、"
                "版本与复审。三层模型来源于 Meaning Intelligence canon，BAS 包版本不能替代它。",
                "body",
                s,
            ),
            p("6 · Seven-day protocol / 七日测试", "chapter", s),
            p(
                "Days 1–2: work tasks. Days 3–4: learning tasks. Days 5–6: life tasks. Day 7: review. "
                "Record outcome, reversibility and zero-reset behavior each day; do not infer population-level "
                "effectiveness from one self-recorded week. / 第 1–2 天测工作，第 3–4 天测学习，第 5–6 天测生活，"
                "第 7 天复盘。每天记录结果、可回返性与零重置表现；一周自评不能推出总体有效性。",
                "body",
                s,
            ),
            p("7 · Claim governance and evidence / Claim 治理与证据", "chapter", s),
            p(
                "Each claim carries <b>ID, Definition, Evidence Status, Claim Status, Test Method and "
                "Falsification Condition</b>. Score 1–5 rates the recorded outcome; E0–E6 describes a separate "
                "verification ladder from discovery and local file through committed fix, remote HEAD and "
                "no-cache verification. A high score without traceable evidence is not validation. / "
                "每个 Claim 包含 ID、定义、证据状态、Claim 状态、测试方法与证伪条件。1–5 分评价记录的结果，"
                "E0–E6 则描述从发现、本地文件到提交、远端 HEAD 与无缓存核验的另一条证据链；"
                "没有可追溯证据的高分不等于验证。",
                "body",
                s,
            ),
            callout(
                "<b>Falsification / 证伪</b> · A retuning claim should fail when the baseline cannot be restored, "
                "the change cannot be isolated, or the claimed result cannot be reproduced from the recorded "
                "procedure. BAS-P001 is a self-recorded engineering reproduction, not independent proof of "
                "general effectiveness. / 若基线无法恢复、改动无法隔离，或按记录流程无法复现，相关可再调主张"
                "即应被证伪。BAS-P001 是自记的工程复现，不是普遍有效性的独立证明。",
                s,
                width,
            ),
            p("Demo boundaries / 演示边界", "chapter", s),
            p(
                "Topology exports one PNG frame; Cognitive OS uses preset values and self-assessment; RAC is a "
                "local state-machine simulation; Z Scale is an unvalidated 10-question self-report; W0–W5 is an "
                "illustrative formula, not a calibrated scale. / 拓扑只导出一张 PNG；认知 OS 使用预设值与自评；"
                "RAC 是本地状态机模拟；Z Scale 是未验证的 10 题自评；W0–W5 是示意公式，不是校准量表。",
                "body",
                s,
            ),
            p(
                "Companion assets / 配套资料 · assets/baseline_50s_trailer.mp4 (50.04s) · "
                "narration_CN.txt · narration_EN.txt · narration_EN.srt · "
                "github.com/gogptsss/baseline-agent-system · baseline-agent-system.pages.dev",
                "small",
                s,
            ),
        ]
    )
    return story


def ebook_story(version: dict, s: dict[str, ParagraphStyle], width: float) -> list:
    story = title_block(
        "Baseline Agent System / 定锚系统",
        "Bilingual Field Guide / 双语实战手册",
        version,
        "ebook",
        s,
        width,
    )
    story.extend(
        [
            callout(
                "<b>Use this guide / 使用方式</b> · Read the English and Chinese columns as one procedure. "
                "Record real actions and evidence; demo exports are examples, not measured outcomes. / "
                "中英两列是同一步骤的两种表达。记录真实行动与证据；演示导出是示例，不是测量结果。",
                s,
                width,
            ),
            bilingual_block(
                "1",
                "Start from a baseline",
                "从基线开始",
                "Choose three recurring tasks. Write the input, expected output, checklist and failure condition before optimizing the prompt.",
                "选择三个重复任务。先写输入、预期输出、检查清单与失败条件，再优化提示词。",
                s,
                width,
            ),
            bilingual_block(
                "2",
                "Apply four principles",
                "运用四项原则",
                "Be consistent, keep a return path, tune one variable at a time, and never treat a failed attempt as a reason to erase the baseline.",
                "保持一致，保留回返路径，一次只调一个变量；失败不是抹掉基线的理由。",
                s,
                width,
            ),
            bilingual_block(
                "3",
                "Run the personal layer",
                "运行个人层",
                "Assign a claim ID such as BAS-P001. Score the outcome 1–5. Keep E0–E6 evidence separate, and retune no more than one point per day.",
                "为 Claim 编号，例如 BAS-P001。结果记 1–5 分；E0–E6 证据单独记录；每天最多微调一点。",
                s,
                width,
            ),
            bilingual_block(
                "4",
                "Share through the team layer",
                "通过团队层共享",
                "Use Draft, Under Test, Survived or Falsified. Share definitions and tests before sharing conclusions. A failed threshold marks the claim; it does not invite debate by volume.",
                "使用草稿、测试中、幸存、已证伪四种状态。先共享定义与测试，再共享结论；未过阈值就标记 Claim，不以声量替代证据。",
                s,
                width,
            ),
            PageBreak(),
            bilingual_block(
                "5",
                "Stabilize the organization layer",
                "稳定组织层",
                "Change versions only in VERSION.yaml. Store templates, review notes and rollback points beside the work. Keep the three-layer canon distinct from the package version.",
                "版本只在 VERSION.yaml 中变更。模板、复审记录与回滚点随工作保存；三层 canon 与包版本分开管理。",
                s,
                width,
            ),
            bilingual_block(
                "6",
                "Complete the seven-day check-in",
                "完成七日签到",
                "Days 1–2 work, 3–4 learn, 5–6 live, and day 7 review. Record consistency, reversibility and zero reset. Export the sheet only as a personal record.",
                "第 1–2 天工作、3–4 天学习、5–6 天生活、第 7 天复盘。记录一致性、可逆性与零重置；表格导出仅作个人记录。",
                s,
                width,
            ),
            bilingual_block(
                "7",
                "Retune one point",
                "微调一点",
                "Keep what survived, change one point, rerun the same test, and compare like with like. If it fails, return to the baseline and record the falsification condition.",
                "保留幸存项，只改一点，用同一测试重跑，并作同口径比较。失败就回到基线，记录证伪条件。",
                s,
                width,
            ),
            p("A compact evidence ladder / 简明证据阶梯", "chapter", s),
            p(
                "E0 issue flagged → E1 visible locally → E2 present in committed version → E3 corrected file → "
                "E4 fix committed and pushed → E5 remote HEAD confirmed → E6 no-cache response verified. "
                "Do not skip a rung or describe a local change as remotely live. / E0 发现问题 → E1 本地可见 → "
                "E2 提交版本存在 → E3 文件修正 → E4 提交并推送 → E5 确认远端 HEAD → E6 无缓存核验。"
                "不可跳级，也不可把本地修改说成已上线。",
                "body",
                s,
            ),
            callout(
                "<b>Boundary / 边界</b> · The site does not control a real Agent. RAC rollback, Z Scale results and "
                "W0–W5 scores are local demonstrations. Independent validation is still required before making "
                "effectiveness claims. / 网站不控制真实 Agent。RAC 回滚、Z Scale 结果与 W0–W5 分数都是本地演示；"
                "在提出有效性主张前仍需独立验证。",
                s,
                width,
            ),
            p("Practice set / 练习包", "chapter", s),
            p(
                "templates/Baseline_7Day_Test_Checkin.xlsx · templates/Baseline_3Layers_Template.xlsx · "
                "templates/BASELINE_Sheets_Template.xlsx · REPLICATION.md · EVIDENCE-BAS-P001.md",
                "small",
                s,
            ),
            p(
                "Watch and listen / 观看与收听 · assets/baseline_50s_trailer.mp4 (50.04s; speech 00:00–46.30, "
                "silent end card 46.30–50.04) · narration_CN.txt · narration_EN.txt · narration_EN.srt",
                "small",
                s,
            ),
        ]
    )
    return story


def build_document(
    path: Path,
    title: str,
    label: str,
    version: dict,
    story: list,
) -> None:
    doc = SimpleDocTemplate(
        str(path),
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=21 * mm,
        title=title,
        author="BAS - Baseline Agent System",
        subject=f"BAS v{version['version']} - {label} v{version['components'][label]}",
        creator="scripts/generate_books.py",
        keywords="BAS, Baseline Agent System, concept demo, retunability",
        pageCompression=1,
    )
    doc.build(
        story,
        onFirstPage=lambda canvas, document: footer(canvas, document, version, label),
        onLaterPages=lambda canvas, document: footer(canvas, document, version, label),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", help="Path to an embeddable CJK TTF/OTF font")
    args = parser.parse_args()

    rl_config.invariant = 1
    font_path = find_font(args.font)
    pdfmetrics.registerFont(TTFont(FONT_NAME, str(font_path), subfontIndex=0))
    pdfmetrics.registerFontFamily(
        FONT_NAME,
        normal=FONT_NAME,
        bold=FONT_NAME,
        italic=FONT_NAME,
        boldItalic=FONT_NAME,
    )
    version = load_version()
    s = styles()
    width = A4[0] - 36 * mm
    book_dir = ROOT / "book"
    book_dir.mkdir(parents=True, exist_ok=True)

    documents = [
        (
            book_dir / "Baseline_Whitepaper.pdf",
            f"Baseline Agent System - Concept Whitepaper v{version['components']['whitepaper']}",
            "whitepaper",
            whitepaper_story(version, s, width),
        ),
        (
            book_dir / "Baseline_Bilingual_Ebook.pdf",
            f"Baseline Agent System - Bilingual Field Guide v{version['components']['ebook']}",
            "ebook",
            ebook_story(version, s, width),
        ),
    ]
    for path, title, label, story in documents:
        temporary = path.with_suffix(".tmp.pdf")
        build_document(temporary, title, label, version, story)
        temporary.replace(path)
        print(f"Generated {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
