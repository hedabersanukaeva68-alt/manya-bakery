from pathlib import Path
import json
import shutil

root = Path(__file__).resolve().parent
dist = root / "dist"
(dist / "server").mkdir(parents=True, exist_ok=True)
(dist / ".openai").mkdir(exist_ok=True)
shutil.copy(root / ".openai" / "hosting.json", dist / ".openai")
shutil.copytree(root / "drizzle", dist / "drizzle", dirs_exist_ok=True)
types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css"}
files = {
    path.name: [types[path.suffix], path.read_text(encoding="utf-8")]
    for path in sorted((root / "Сайт").iterdir())
    if path.suffix in types
}
menu = (root / "Сайт" / "Ассортимент.js").read_text(encoding="utf-8").split("=", 1)[1]
source = "const FILES = " + json.dumps(files, ensure_ascii=False) + ";\nconst MENU =" + menu
source += "\n" + (root / "Облако.js").read_text(encoding="utf-8")
(dist / "server" / "index.js").write_text(source, encoding="utf-8")
