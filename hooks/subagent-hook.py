#!/usr/bin/env python3
# Claude Code SubagentStart / SubagentStop hook for Pixel Base.
# Appends one JSON line per event to ~/.orca/pixel-base/subagents.jsonl. Writes nothing else.
# Only ids, type and time are kept: no prompts, transcripts or messages.
import json, os, sys, time

LOG = os.path.join(os.path.expanduser('~'), '.orca', 'pixel-base', 'subagents.jsonl')
MAX_BYTES = 256 * 1024

try:
    data = json.load(sys.stdin)
except Exception:
    data = {}

event = data.get('hook_event_name') or ''
if event not in ('SubagentStart', 'SubagentStop'):
    print('{}')
    sys.exit(0)

rec = {
    'event': event,
    'ts': int(time.time() * 1000),
    'session': data.get('session_id') or '',
    'agent_id': data.get('agent_id') or '',
    'agent_type': data.get('agent_type') or '',
    'pane': os.environ.get('ORCA_PANE_KEY') or '',
}

try:
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    if os.path.exists(LOG) and os.path.getsize(LOG) > MAX_BYTES:
        with open(LOG) as f:
            lines = f.readlines()[-200:]
        with open(LOG, 'w') as f:
            f.writelines(lines)
    with open(LOG, 'a') as f:
        f.write(json.dumps(rec) + '\n')
except Exception:
    pass

print('{}')
