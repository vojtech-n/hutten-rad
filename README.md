# 🎂 HÜTTEN-RAD 3000 · Anička & Josefína Geburtstag Kolo Štěstí 🇦🇹🇨🇿

- **Live stránka (GitHub Pages)**: **https://vojtech-n.github.io/hutten-rad/**
- **Live API (Render + GitHub Gist persistence)**: **https://hutten-rad.onrender.com/health**

Jednoduché studentské kolo štěstí pro **4 kuchařské dvojice** (`Josefína + Šimon`, `Radka + Kuba`, `Klárka + Tomáš`, `Anička + Vojtěch`) na narozeninový výlet do Rakouska (**Anička & Josefína Geburtstag**).

## Jak to funguje
1. **Živý společný seznam jídel**: Kdo přidá, upraví nebo smaže jídlo, všem ostatním se změna hned projeví živě přes SSE (žádné kopírování odkazů).
2. **Schválení všemi 4 dvojicemi**: Než se kolo odemkne, musí všechny 4 dvojice kliknout na **✅ Schvalujeme seznam jídel!**. Jakákoli úprava jídel schválení automaticky vynuluje.
3. **Současné točení bez duplicit**: Jakmile schválí 4/4, můžete kliknout na **TOČ!** klidně všichni ve stejnou vteřinu. Server atomicky zarezervuje každé dvojici jiné volné jídlo, ostatním ukáže *🎡 Právě točí...* a po skončení 01:03.35 Eric Andre kola ho odhalí všem živě.
4. **Trvalé uložení**: Stav se ukládá na Render serveru i do privátního GitHub Gistu, takže přežije i uspání/restart Render free tieru.
