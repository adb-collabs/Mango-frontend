#!/usr/bin/env python3
"""Lambang Mango: belahan mangga dengan potongan "hedgehog". Kulit ditekan cembung sehingga daging buah terbuka
menjadi kisi kubus yang melengkung. Tiap kubus adalah satu Pusat Riset yang tetap utuh dan tumbuh dari satu kulit
yang sama (ACC). Warna kubus naik lima tingkat, hijau muda ke jingga tua, mengikuti Gate 1 sampai 5 (CRL);
celah di antara kubus adalah daging buah yang menyatukannya.

Pemakaian: python3 scripts/brand/buat-lambang.py > scripts/brand/mango-lambang.svg
"""
import math

LIMA = ["#8CC63F", "#C7CF2F", "#F6BE1E", "#F5912A", "#E35B21"]  # CRL 1..5
DAGING = "#FFE6A3"
KULIT, KULIT_TEPI, DAUN, TULANG, TANGKAI = "#1F5B2F", "#5C9E3C", "#2A7038", "#B6DC93", "#4A3220"
BUAH = ("M33.2 12.2C47.6 11.2 57.4 22.8 56.4 37.2 55.4 51 45.4 60.2 32.4 60.2 24.8 60.2 17.6 58 12.6 52.8 "
        "15.6 51 18.4 47.8 18.6 42.6 18.8 36.6 14.4 32.2 15.4 25.2 16.6 17.4 24 12.8 33.2 12.2Z")
C = (35.2, 36.6)
R = 27.0
PUTAR = math.radians(-32)
N = 8


def peta(u, v):
    """Bujur sangkar [-1,1]^2 ke cakram (permukaan cembung), lalu diputar mengikuti kemiringan buah."""
    # proyeksi bola: kubus di tengah tampak besar dan memampat ke tepi, sehingga permukaan terbaca cembung
    k = 1.25
    u, v = math.sin(u * k) / math.sin(k), math.sin(v * k) / math.sin(k)
    x = u * math.sqrt(1 - v * v / 2)
    y = v * math.sqrt(1 - u * u / 2)
    xr = x * math.cos(PUTAR) - y * math.sin(PUTAR)
    yr = x * math.sin(PUTAR) + y * math.cos(PUTAR)
    return C[0] + R * xr, C[1] + R * yr


def sel():
    out = []
    step = 2 / N
    for i in range(N):
        for j in range(N):
            u0, v0 = -1 + i * step, -1 + j * step
            u1, v1 = u0 + step, v0 + step
            # tiap tepi dibagi agar lengkungnya ikut
            tepi = []
            for t in range(4):
                tepi.append(peta(u0 + (u1 - u0) * t / 4, v0))
            for t in range(4):
                tepi.append(peta(u1, v0 + (v1 - v0) * t / 4))
            for t in range(4):
                tepi.append(peta(u1 - (u1 - u0) * t / 4, v1))
            for t in range(4):
                tepi.append(peta(u0, v1 - (v1 - v0) * t / 4))
            # kematangan: dari kiri bawah (dekat tepi kulit) ke kanan atas (dekat tangkai)
            cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
            t = (cu - cv + 2) / 4  # 0..1 sepanjang diagonal
            t = (t - 0.2) / 0.6    # hanya bagian yang tampak di dalam buah
            idx = max(0, min(4, int(t * 5)))
            d = "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in tepi) + "Z"
            out.append(f'<path d="{d}" fill="{LIMA[idx]}"/>')
    return "\n    ".join(out)


print(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <title>Mango</title>
  <defs><clipPath id="buah"><path d="{BUAH}"/></clipPath></defs>
  <path d="M33.6 12.6c-.4-3.4-1.8-6-4.2-8" fill="none" stroke="{TANGKAI}" stroke-width="2.3" stroke-linecap="round"/>
  <path d="M34.6 12.4c2.4-7.2 10.4-10.8 20.4-9.2-1.8 9.4-10.6 14-20.4 9.2Z" fill="{DAUN}"/>
  <path d="M35.6 11.8c5.6-2.4 11-5.4 16-8.2M41 9.2l1.2-3.4M45.6 7l1.4-2.6M43.4 8.1l3.6.9" fill="none" stroke="{TULANG}" stroke-width="0.85" stroke-linecap="round"/>
  <path d="{BUAH}" fill="{DAGING}"/>
  <g clip-path="url(#buah)" stroke="{DAGING}" stroke-width="1.5" stroke-linejoin="round">
    {sel()}
  </g>
  <path d="{BUAH}" fill="none" stroke="{KULIT_TEPI}" stroke-width="3.4"/>
  <path d="{BUAH}" fill="none" stroke="{KULIT}" stroke-width="1.8"/>
</svg>''')
