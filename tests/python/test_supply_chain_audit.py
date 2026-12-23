"""Hold the scheduled audit to reporting on both lockfiles, whatever each one finds.

GitHub skips the remaining steps of a job once one of them fails. With both
audits in one job, every red JavaScript run ended before `pip-audit` started,
so an advisory in uv.lock stayed invisible for as long as pnpm-lock.yaml had
one of its own. A skipped step does not look wrong in the run list, so the
separation is checked here instead of left to whoever next edits the file.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parent.parent.parent
AUDIT_WORKFLOW = ROOT / ".github" / "workflows" / "supply-chain-audit.yml"

JAVASCRIPT_AUDIT = "pnpm audit"
PYTHON_AUDIT = "pip-audit --requirement"


def _jobs() -> dict[str, dict[str, Any]]:
    jobs: dict[str, dict[str, Any]] = yaml.safe_load(AUDIT_WORKFLOW.read_text(encoding="utf-8"))[
        "jobs"
    ]
    return jobs


def _job_running(command: str) -> str:
    names = [
        name
        for name, job in _jobs().items()
        if any(command in step.get("run", "") for step in job["steps"])
    ]
    assert len(names) == 1, f"expected one job to run `{command}`, found {names}"
    return names[0]


def test_a_failing_audit_cannot_skip_the_other_one() -> None:
    javascript, python = _job_running(JAVASCRIPT_AUDIT), _job_running(PYTHON_AUDIT)
    assert javascript != python, (
        f"job {python!r} runs both audits, so the first to fail skips the second"
    )
    for name in (javascript, python):
        assert "needs" not in _jobs()[name], f"job {name!r} waits on another job's success"


def test_an_audit_that_finds_something_fails_the_run() -> None:
    for command in (JAVASCRIPT_AUDIT, PYTHON_AUDIT):
        job = _jobs()[_job_running(command)]
        step = next(step for step in job["steps"] if command in step.get("run", ""))
        for scope in (job, step):
            assert "continue-on-error" not in scope, f"`{command}` may fail unnoticed"
            assert "if" not in scope, f"`{command}` may be skipped"
