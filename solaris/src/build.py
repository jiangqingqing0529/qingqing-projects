#!/usr/bin/env python3
"""Assemble the single-file SOLARIS app from the split sources."""
from pathlib import Path

HERE = Path(__file__).resolve().parent
js = (HERE / 'app_core.js').read_text() + '\n\n' + (HERE / 'app_scene.js').read_text()
html = (HERE / 'head.html').read_text() + js + '\n' + (HERE / 'tail.html').read_text()
out = HERE / 'solaris.html'
out.write_text(html)
print('wrote', out, len(html.encode('utf-8')), 'bytes')
