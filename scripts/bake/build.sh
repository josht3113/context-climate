#!/bin/bash
set -e
S=/home/claude/om/src; O=/home/claude/context-climate/public/orders-of-magnitude.html
{ cat $S/head.html; cat $S/mp4muxer.html; echo "<script>"; cat $S/util.js $S/micro.js $S/space.js $S/render.js $S/gifenc.js $S/export.js $S/ui.js; echo "</script>"; echo "</body>"; echo "</html>"; } > $O
awk '/^<script>$/{f=1;next} /^<\/script>$/{f=0} f' $O > /tmp/om_check.js && node --check /tmp/om_check.js && echo "syntax ok $(wc -c < $O) bytes"
