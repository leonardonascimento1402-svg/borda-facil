"""Gera os arquivos de tests/referencia com o pyembroidery.

Só é preciso rodar de novo se os casos mudarem:
    pip install pyembroidery && python3 tests/gerar-referencia.py
"""
import json
from pathlib import Path

import pyembroidery as pe

PASTA = Path(__file__).parent / "referencia"
CORES = {5: 0xED171F, 20: 0x000000, 2: 0x0A55A3}  # código Brother -> cor

CASOS = {
    "uma-cor": {
        "cores": [5],
        "pontos": [[-200, -100, 1], [-200, -100, 0], [-170, -100, 0], [-140, -95, 0],
                   [200, 100, 0], [170, 100, 0], [170, 100, 4]],
    },
    "tres-cores": {
        "cores": [5, 20, 2],
        "pontos": [[-300, -300, 1], [-300, -300, 0], [-250, -280, 0], [-200, -300, 0],
                   [-200, -300, 2], [100, 50, 1], [100, 50, 0], [130, 63, 0], [67, 0, 0],
                   [67, 0, 5], [-40, 90, 1], [-40, 90, 0], [-10, 120, 0],
                   [-10, 120, 5], [300, 300, 1], [300, 300, 0], [270, 237, 0], [270, 237, 4]],
    },
}

PASTA.mkdir(exist_ok=True)
for nome, caso in CASOS.items():
    padrao = pe.EmbPattern()
    padrao.extras["name"] = nome
    for codigo in caso["cores"]:
        fio = pe.EmbThread()
        fio.color = CORES[codigo]
        padrao.add_thread(fio)
    padrao.stitches = [list(p) for p in caso["pontos"]]
    # encode=False: grava os pontos exatamente como estão aqui
    pe.write_pes(padrao, str(PASTA / f"{nome}.pes"), {"pes version": 1, "encode": False})
    dst = pe.EmbPattern()
    dst.extras["name"] = nome
    dst.threadlist = padrao.threadlist
    dst.stitches = [list(p) for p in caso["pontos"]]
    pe.write_dst(dst, str(PASTA / f"{nome}.dst"))
    (PASTA / f"{nome}.json").write_text(json.dumps({"nome": nome, **caso}) + "\n")
