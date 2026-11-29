import pytest
from productivity import summarize


def test_stream(tmp_path):
    p = tmp_path / 'events.csv'
    p.write_text('actor,action,created_at\n7,task.completed,2026-01-01T00:00:00Z\n7,task.updated,2026-01-01T00:00:00Z\n8,bad,invalid\n')
    result = summarize(p)
    assert result['valid_events'] == 2
    assert result['invalid_rows'] == 1
    assert result['actors']['7'] == {'events': 2, 'completed': 1}


def test_empty(tmp_path):
    p = tmp_path / 'events.csv'
    p.write_text('actor,action,created_at\n')
    assert summarize(p)['valid_events'] == 0


def test_missing_columns(tmp_path):
    p = tmp_path / 'events.csv'
    p.write_text('wrong\n')
    with pytest.raises(ValueError):
        summarize(p)
