"""The picoagents command line."""

import pytest

from picoagents import __version__
from picoagents.cli import main


def test_version_is_the_installed_version(monkeypatch, capsys):
    monkeypatch.setattr("sys.argv", ["picoagents", "--version"])
    with pytest.raises(SystemExit):
        main()
    assert capsys.readouterr().out.strip() == f"picoagents {__version__}"
