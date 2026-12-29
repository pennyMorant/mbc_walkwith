from __future__ import annotations

import argparse

from . import desktop_bridge
from .config import AppConfig, load_config
from .diagnostics import run_diagnostics, summarize_diagnostics
from .media_range import parse_time_position
from .pipeline import process_media


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    if args.command == "gui":
        return desktop_bridge.run_desktop(args.config)

    config = load_config(args.config)
    if args.command == "doctor":
        results = run_diagnostics(config)
        ok, summary = summarize_diagnostics(results)
        for item in results:
            status = "OK" if item.ok else "FAIL"
            print(f"[{status}] {item.name}: {item.detail}")
        print(summary)
        return 0 if ok else 1

    if args.command == "process":
        result = process_media(
            config,
            args.source_file,
            output_dir=args.output_dir,
            start_seconds=args.start,
            end_seconds=args.end,
            log=print,
        )
        print(f"Audio: {result.outputs.audio_file}")
        print(f"Transcript: {result.outputs.transcript_text_file}")
        return 0

    if args.command == "bridge":
        return _run_bridge(args, config)

    parser.print_help()
    return 1


def _run_bridge(args: argparse.Namespace, config: AppConfig) -> int:
    if args.request == "describe":
        return desktop_bridge.describe(config)
    if args.request == "probe":
        return desktop_bridge.probe(config, args.source_file)
    if args.request == "download":
        return desktop_bridge.download(config, args.link)
    if args.request == "save-transcript":
        return desktop_bridge.save_transcript(
            config, args.source_file, args.output_dir
        )
    if args.request == "details":
        return desktop_bridge.details(config, args.source_file, args.output_dir)
    if args.request == "fetch-model":
        return desktop_bridge.fetch_model(args.model)
    if args.request == "follow-obs":
        return desktop_bridge.follow_obs(config, args.folder, args.model, args.language)
    if args.request == "sign-in":
        return desktop_bridge.sign_in(config)
    if args.request == "send":
        return desktop_bridge.send(config, args.output_dir)
    return desktop_bridge.process(
        config,
        args.source_file,
        args.output_parent,
        args.start,
        args.end,
        args.model,
        args.language,
    )


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="sermon-studio")
    subparsers = parser.add_subparsers(dest="command")

    doctor = subparsers.add_parser("doctor")
    doctor.add_argument("--config", required=True)

    process = subparsers.add_parser("process")
    process.add_argument("--config", required=True)
    process.add_argument("--source-file", required=True)
    process.add_argument("--output-dir")
    _add_range(process)

    gui = subparsers.add_parser("gui")
    gui.add_argument("--config", required=True)

    bridge = subparsers.add_parser("bridge", help="For the desktop program.")
    requests = bridge.add_subparsers(dest="request", required=True)
    for name in (
        "describe", "probe", "download", "process", "save-transcript",
        "details", "sign-in", "send", "follow-obs", "fetch-model",
    ):
        request = requests.add_parser(name)
        request.add_argument("--config", required=True)
        if name == "download":
            request.add_argument("--link", required=True)
        elif name not in {"describe", "sign-in", "send", "follow-obs", "fetch-model"}:
            request.add_argument("--source-file", required=True)
        if name in {"save-transcript", "details", "send"}:
            request.add_argument("--output-dir", required=True)
        if name == "fetch-model":
            request.add_argument("--model", required=True)
        if name == "follow-obs":
            request.add_argument("--folder", required=True)
            request.add_argument("--model", required=True)
            request.add_argument("--language", help="Left out: detected.")
        if name == "process":
            request.add_argument("--output-parent")
            request.add_argument("--model", required=True)
            request.add_argument("--language", help="Left out: detected.")
            _add_range(request)
    return parser


def _add_range(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--start",
        type=_time_position,
        default=0,
        help="Start position in seconds, MM:SS, or HH:MM:SS (default: 0).",
    )
    parser.add_argument(
        "--end",
        type=_time_position,
        help="End position in seconds, MM:SS, or HH:MM:SS (default: media end).",
    )


def _time_position(value: str) -> float:
    try:
        return parse_time_position(value)
    except ValueError as error:
        raise argparse.ArgumentTypeError(str(error)) from error
