"""Descarga el último precio de cierre de cada ETF de tickers.txt y lo guarda
en precios.json. Lo ejecuta GitHub cada mañana (ver .github/workflows/precios.yml).
Solo usa la biblioteca estándar de Python: no hay nada que instalar."""
import json, time, urllib.request, datetime, pathlib, sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
URL = "https://query1.finance.yahoo.com/v8/finance/chart/{}?range=10d&interval=1d"

def leer_tickers():
    lineas = (RAIZ / "tickers.txt").read_text().splitlines()
    return [l.strip() for l in lineas if l.strip() and not l.startswith("#")]

def precio(ticker):
    pet = urllib.request.Request(URL.format(ticker), headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(pet, timeout=20) as r:
        datos = json.load(r)["chart"]["result"][0]
    cierres = [c for c in datos["indicators"]["quote"][0]["close"] if c is not None]
    meta = datos["meta"]
    return {
        "precio": round(cierres[-1], 4),
        "anterior": round(cierres[-2], 4) if len(cierres) > 1 else None,
        "moneda": meta.get("currency"),
        "nombre": meta.get("longName") or meta.get("shortName") or ticker,
    }

def main():
    destino = RAIZ / "precios.json"
    previo = json.loads(destino.read_text()) if destino.exists() else {"precios": {}}
    salida = {"actualizado": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "precios": {}}
    fallos = []
    for t in leer_tickers():
        try:
            salida["precios"][t] = precio(t)
        except Exception as e:  # si uno falla, se conserva su precio anterior
            fallos.append(f"{t}: {e}")
            if t in previo["precios"]:
                salida["precios"][t] = previo["precios"][t]
        time.sleep(1)
    destino.write_text(json.dumps(salida, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps(salida, ensure_ascii=False, indent=1))
    if fallos:
        print("Fallos:", *fallos, sep="\n  ")
        if len(fallos) == len(leer_tickers()):
            sys.exit(1)

if __name__ == "__main__":
    main()
