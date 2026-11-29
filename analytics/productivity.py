"""Streaming task-activity CSV aggregation; memory proportional to assignees."""
import csv
from collections import Counter, defaultdict
from datetime import datetime


def summarize(path):
    counts = Counter()
    people = defaultdict(lambda: {'events': 0, 'completed': 0})
    invalid = 0
    with open(path, encoding='utf-8-sig', newline='') as stream:
        reader = csv.DictReader(stream)
        if not {'actor', 'action', 'created_at'} <= set(reader.fieldnames or []):
            raise ValueError('Required columns: actor, action, created_at')
        for row in reader:
            try:
                actor = row['actor'].strip()
                action = row['action'].strip()
                stamp = datetime.fromisoformat(row['created_at'].replace('Z', '+00:00'))
                if not actor or action not in {'task.created', 'task.updated', 'task.deleted', 'task.completed'} or stamp.tzinfo is None:
                    raise ValueError('Invalid event')
            except (ValueError, AttributeError, TypeError):
                invalid += 1
                continue
            counts[action] += 1
            people[actor]['events'] += 1
            people[actor]['completed'] += int(action == 'task.completed')
    return {'valid_events': sum(counts.values()), 'invalid_rows': invalid, 'actions': dict(counts), 'actors': dict(people)}


if __name__ == '__main__':
    import argparse, json
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv')
    args = parser.parse_args()
    print(json.dumps(summarize(args.csv), indent=2))
