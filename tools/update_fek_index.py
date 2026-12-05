#!/usr/bin/env python3
"""Index official gazette PDFs; keyword hits are research leads, never entitlements.
Usage: python tools/update_fek_index.py [--source-list ...] [--output ...].
On demand and bounded: no address/user data; only exact public FEK IDs.
Requires Poppler pdftotext and Python 3.9+.
"""
import argparse, datetime as dt, hashlib, json, re, subprocess, tempfile, time, unicodedata, os
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlencode

HERE=Path(__file__).resolve().parent
KEY=re.compile(r"^(?:1|2|3|4|15)/\d{4}/[1-9]\d{0,5}$")
PATTERN=re.compile(r"ζων(?:η|ες|ων)\s+(?:ειδικων\s+)?(?:πολεοδομικων\s+)?κινητρων|(?:αυξησ\w*|προσαυξησ\w*)\s+(?:του\s+)?(?:επιτρεπομεν\w*\s+)?συντελεστ\w*\s+δομησ\w*|κινητρ\w*.{0,100}συντελεστ\w*\s+δομησ\w*")
def norm(s):
    return re.sub(r"\s+"," ","".join(c for c in unicodedata.normalize("NFD",s.lower()) if not unicodedata.combining(c))).strip()
def analyze(text):
    pages=text.split("\f")
    if pages and not pages[-1].strip():pages.pop()
    excerpts=[]; readable=0
    for i,p in enumerate(pages,1):
        n=norm(p)
        if len(re.findall(r"[α-ω]",n))>40: readable+=1
        for m in list(PATTERN.finditer(n))[:2] if len(excerpts)<12 else []:
            excerpt=n[max(0,m.start()-100):min(len(n),m.end()+140)]
            percentages=sorted(set(re.findall(r"\b\d{1,3}(?:[,.]\d+)?\s*%",excerpt)))
            excerpts.append({"page":i,"excerpt":excerpt,"percentages":percentages})
            if len(excerpts)>=12: break
    return {"status":"text" if readable else "scan_or_no_text","pages":len(pages),"readablePages":readable,"hits":excerpts}
def fetch(key,ocr=False):
    url=f"https://api.et.gr/apiFEK/{key}/pdf"
    with urlopen(Request(url,headers={"User-Agent":"ConstructionCalculator-FEK-index/1.0"}),timeout=35) as r:
        raw=r.read(40_000_001)
    if not raw.startswith(b"%PDF-") or len(raw)>40_000_000:raise ValueError("invalid or oversized PDF")
    with tempfile.TemporaryDirectory() as tmp:
        f=Path(tmp)/"doc.pdf";f.write_bytes(raw)
        text=subprocess.run(["pdftotext","-layout",str(f),"-"],capture_output=True,check=True,timeout=60).stdout.decode("utf-8","replace")
        result=analyze(text)
        # OCR only for documents with no reliable text, and bounded to 20 pages.
        if ocr and result["status"]=="scan_or_no_text":
            info=subprocess.run(["pdfinfo",str(f)],capture_output=True,check=True,timeout=20).stdout.decode()
            pages=int(re.search(r"^Pages:\s+(\d+)",info,re.M).group(1))
            result["ocrAttempted"]=True
            result["pages"]=pages
            if pages<=20:
                parts=[]
                for number in range(1,pages+1):
                    prefix=Path(tmp)/"page"
                    subprocess.run(["pdftoppm","-f",str(number),"-l",str(number),"-r","170","-png","-singlefile",str(f),str(prefix)],check=True,capture_output=True,timeout=30)
                    parts.append(subprocess.run(["tesseract",str(prefix)+".png","stdout","-l","ell","--psm","3"],capture_output=True,check=True,timeout=45,env=os.environ).stdout.decode("utf-8","replace"))
                result=analyze("\f".join(parts));result["status"]="ocr" if result["readablePages"] else "scan_or_no_text"
                result["ocrPages"]=pages
                result["ocrAttempted"]=True
    return {"url":url,"sha256":hashlib.sha256(raw).hexdigest(),**result}
def discover_gis():
    """Discover exact recent planning references from public GIS metadata.
    Empty/missing metadata does not imply no legal plans.
    """
    base="https://mapsrv16.terra.gr/server/rest/services/EniaiosPsifiakosChartis/e_Poleodomia040323/MapServer"
    found=set(); reports=[]
    for layer in (28,29):
        query=urlencode({"f":"json","where":"Etos >= 2025","outFields":"ArithmosFek,Etos,Teuxos,ThemaDiagrammatos","returnGeometry":"false","resultRecordCount":1000})
        try:
            with urlopen(f"{base}/{layer}/query?{query}",timeout=35) as r:data=json.load(r)
            if data.get("error") or not isinstance(data.get("features"),list):raise ValueError("invalid GIS response")
            for row in data["features"]:
                v=row["attributes"];title=norm(v.get("ThemaDiagrammatos") or "")
                if not any(x in title for x in ("πολεοδομικ", "ζωνες κινητρ", "ζωνων κινητρ")):continue
                issue={"α":1,"β":2,"γ":3,"δ":4,"ααπ":15}.get(norm(v.get("Teuxos") or "").replace(".",""))
                key=f"{issue}/{v.get('Etos')}/{v.get('ArithmosFek')}"
                if KEY.fullmatch(key):found.add(key)
            reports.append({"layer":layer,"rows":len(data["features"]),"truncated":bool(data.get("exceededTransferLimit"))})
        except Exception:reports.append({"layer":layer,"error":True})
    return sorted(found)[:30],reports

def main():
    p=argparse.ArgumentParser();p.add_argument("--source-list",type=Path,default=HERE/"fek-sources.json");p.add_argument("--output",type=Path,default=HERE.parent/"fek-index.json");p.add_argument("--embed",type=Path,default=None);p.add_argument("--ocr",action="store_true");p.add_argument("--reuse",action="store_true");p.add_argument("--discover-gis",action="store_true")
    args=p.parse_args();keys=json.loads(args.source_list.read_text())
    if not isinstance(keys,list) or len(keys)>100 or any(not isinstance(k,str) or not KEY.fullmatch(k) for k in keys):raise ValueError("invalid or excessive source list")
    extra,discovery=discover_gis() if args.discover_gis else ([],[])
    keys=sorted(set(keys+extra));print("GIS discovery",discovery,"new candidate references:", len(extra),flush=True)
    docs=json.loads(args.output.read_text()).get("documents",{}) if args.reuse and args.output.exists() else {}
    for key in sorted(set(keys)):
        if key in docs and (docs[key].get("status") in {"text","ocr"} or docs[key].get("ocrAttempted")):continue
        try:docs[key]=fetch(key,args.ocr);print(key,docs[key]["status"],len(docs[key]["hits"]),flush=True)
        except Exception as e:
            docs.setdefault(key,{"url":f"https://api.et.gr/apiFEK/{key}/pdf","status":"error","hits":[]});print(key,"error",str(e),flush=True)
        time.sleep(0.7)
    payload={"schema":1,"generated":dt.datetime.now(dt.timezone.utc).isoformat(),"coverage":"explicit source list and bounded GIS discovery; not comprehensive","discovery":discovery,"documents":docs}
    args.output.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n")
    if args.embed:
        html=args.embed.read_text()
        new,count=re.subn(r"/\*FEK_INDEX_START\*/[\s\S]*?/\*FEK_INDEX_END\*/",lambda m:"/*FEK_INDEX_START*/"+json.dumps(payload,ensure_ascii=False,separators=(",",":")).replace("<","\\u003C")+"/*FEK_INDEX_END*/",html,count=1)
        if count!=1:raise ValueError("embedding marker not found")
        args.embed.write_text(new)
if __name__=="__main__":main()
