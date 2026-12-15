# 🎂 HÜTTEN-RAD 3000 · Anička & Josefína Geburtstag Kolo Štěstí 🇦🇹🇨🇿

Live stránka: **https://vojtech-n.github.io/hutten-rad/**

Jednoduché studentské kolo štěstí pro **4 kuchařské dvojice** na narozeninový výlet do Rakouska (**Anička & Josefína Geburtstag**), aby nikdo nevařil stejné jídlo dvakrát.

## Funkce
- **4 předvyplněné (a upravitelné) dvojice**: `Josefína + Šimon`, `Radka + Kuba`, `Klárka + Tomáš`, `Anička + Vojtěch`.
- **Kdo jste? + jen 1 točení na dvojici**: Každý si nejdřív vybere svoji dvojici a má přesně jeden pokus. Vylosované jídlo se zamkne do jídelníčku a zmizí z kola.
- **Eric Andre „Wheel of Prizes“ easter egg**: Při každém točení hraje `assets/wheel-of-prizes.mp3` a rychlost i zpomalení kola jsou synchronizované s audiem — kolo zastaví přesně v `01:03.35` těsně před hláškou *„I'll just move to North Korea“*.
- **Rakousko × Česko zvuky**: Zvuková lišta (*Živijó!*, *Polka*, *Alpský zvon*, *Na zdraví!*) syntetizovaná přes Web Audio API.
- **Sdílení mezi notebooky bez backendu**: Vše se ukládá do `localStorage` a živě kóduje do URL (`#s=...`). Po otočení stačí kliknout na **🔗 Zkopírovat odkaz** a poslat ho dalším do chatu.
