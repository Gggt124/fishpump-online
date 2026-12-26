"""Offline checks and JS behavior tests for thingsboard/widgets/fishpump_rpc_panel.json."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

import tb_dashboard

WIDGET_PATH = Path(__file__).resolve().parent / "widgets" / "fishpump_rpc_panel.json"


class RpcPanelWidgetTest(unittest.TestCase):
    def test_dashboard_check_passes(self):
        self.assertEqual(tb_dashboard.run_check(), [])

    @unittest.skipUnless(shutil.which("node"), "node is required to execute controllerScript")
    def test_widget_blocks_placeholders_and_empty_wifi_connect_ssid(self):
        widget = json.loads(WIDGET_PATH.read_text(encoding="utf-8"))
        script = widget["descriptor"]["controllerScript"]
        harness = r"""
const fs = require('fs');
const src = fs.readFileSync(0, 'utf8');
function makeEl(tag) {
  return {
    tagName: tag,
    className: '',
    textContent: '',
    children: [],
    set innerHTML(v) { this.children = []; },
    querySelector() { return this; },
    appendChild(c) { this.children.push(c); return c; },
  };
}
global.document = { createElement: makeEl };
global.window = { confirm: () => true };
const host = makeEl('div');
const sent = [];
const self = {
  ctx: {
    $container: [host],
    defaultSubscription: { rpcEnabled: true },
    settings: {
      actions: [
        { label: 'tpl', method: 'pump.config.set', params: { nested: { x: 'แก้ก่อนส่ง' } }, edit: true },
        { label: 'wifi_empty', method: 'wifi.connect', params: { ssid: '   ', password: '' }, edit: true },
        { label: 'ok_cmd', method: 'pump.status', params: {}, edit: false },
      ],
    },
    controlApi: {
      sendTwoWayCommand(method, params) {
        sent.push({ method, params });
        return { subscribe: () => {} };
      },
      completedCommand() {},
    },
    detectChanges() {},
  },
};
eval(src);
self.onInit();
const buttons = host.children.filter((r) => r.children).map((r) => r.children.find((c) => c.tagName === 'button'));
const statusEl = host.children[host.children.length - 2];
buttons[0].onclick();
const s0 = statusEl.textContent;
buttons[1].onclick();
const s1 = statusEl.textContent;
buttons[2].onclick();
console.log(JSON.stringify({ sent, s0, s1 }));
"""
        wrapper = "const script = %s;\n" % json.dumps(script) + harness.replace("const src = fs.readFileSync(0, 'utf8');", "const src = script;")
        proc = subprocess.run(["node", "-e", wrapper], capture_output=True, text=True, encoding="utf-8", check=True)
        out = json.loads(proc.stdout.strip())
        self.assertEqual(out["sent"], [{"method": "pump.status", "params": {}}])
        self.assertIn("แก้ก่อนส่ง", out["s0"])
        self.assertIn("ssid", out["s1"])


if __name__ == "__main__":
    unittest.main()
