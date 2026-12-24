"""Exercise the same Forma source through native Scene events and a restart."""
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

with TemporaryDirectory(dir="build") as tmp:
    root = Path(tmp)
    bundle, model = root/"desk.json", root/"model.json"
    bundle.write_bytes(subprocess.check_output(["node","examples/expenses/bundle.mjs"]))

    def run(name,*args):
        png = root/(name+".png")
        p = subprocess.run(["build/forma-ui","--project",bundle,*args,"--dump",
                            "--headless-render",png,"--frames","3"],
                           capture_output=True,text=True,timeout=45)
        log = p.stdout + p.stderr
        assert p.returncode == 0 and png.read_bytes().startswith(b"\x89PNG"), log
        return log

    log = run("review","--file-event","import","examples/expenses/sample.txt","--dump",
              "--tap","next","--dump","--tap","search","--type","Rail",
              "--tap","category","--tap","status","--dump",
              "--tap","claim-2","--tap","note","--type","ticket checked","--tap","approve",
              "--tap","search",*(["--key","backspace"]*4),
              "--tap","claim-5","--dump","--tap","note","--type","first review","--tap","approve",
              "--tap","claim-5","--dump","--tap","note","--type","duplicate fare","--tap","reject",
              "--tap","totals","--save-model",model)
    for label in ["32 claims · 8 import errors","missing-receipt","claim-5|",
                  "1 claims · 8 import errors","Category: travel","Status: review",
                  "Next reviewer: bea","Next reviewer: cy","travel: 52.10","cy: 52.10"]:
        assert label in log, log
    for note in ["ticket checked","first review","duplicate fare","reviewer-rejected"]:
        assert note in model.read_text(), log
    restored = run("resume","--restore-model",model,"--dump","--tap","back")
    assert "cy: 52.10" in restored and "Status: review" in restored, restored
    print("Blood UI: file, queue, search, filters, notes, approvals, rejection, totals and restart passed")
