// Curated list of cutting-tool manufacturers commonly used in US/global machine shops.
// Used to populate <datalist> autocomplete on manufacturer inputs.
// Edit freely.

const MANUFACTURERS = [
  "Accupro",
  "Allied Machine & Engineering",
  "Amana Tool",
  "Atrax",
  "Balax",
  "Berkshire Precision Tool",
  "Big Kaiser",
  "Botek",
  "Carbide Depot",
  "Carmex",
  "Ceratizit",
  "Champion Cutting Tool",
  "Cleveland Tool",
  "Cobra Carbide",
  "Cogsdill",
  "Conical Tool",
  "D'Andrea",
  "Destiny Tool",
  "Dormer Pramet",
  "Emuge-Franken",
  "Fette Tool Systems",
  "Garr Tool",
  "Gleason",
  "Greenfield Industries",
  "Guhring",
  "Harvey Tool",
  "Helical Solutions",
  "Hertel",
  "Hoffmann Group",
  "Imco Carbide Tool",
  "Ingersoll Cutting Tools",
  "Internal Tool",
  "Iscar",
  "Kennametal",
  "Komet",
  "Korloy",
  "Kyocera",
  "Kyocera SGS Precision Tools",
  "Lakeshore Carbide",
  "Lyndex-Nikken",
  "M.A. Ford",
  "Magafor",
  "Mapal",
  "Mastercut Tool",
  "Melin Tool",
  "Micro 100",
  "Mitsubishi Materials",
  "Monster Tool Company",
  "Morse Cutting Tools",
  "Niagara Cutter",
  "Onsrud",
  "OSG",
  "Performance Micro Tool",
  "Precision Twist Drill",
  "ProMAX Tools",
  "Regal Cutting Tools",
  "Sandvik Coromant",
  "Seco Tools",
  "Star SU",
  "Sumitomo Electric",
  "Sutton Tools",
  "Tungaloy",
  "Ultra-Dex",
  "Union Butterfield",
  "Vargus",
  "Vermont Tap & Die",
  "Walter",
  "Walter Prototyp",
  "Walter Titex",
  "Widia",
  "Wohlhaupter",
  "YG-1",
  "Zecha"
];

function fillManufacturerDatalist(id = 'manufacturers-list') {
  const dl = document.getElementById(id);
  if (!dl) return;
  dl.innerHTML = MANUFACTURERS
    .map(m => `<option value="${m.replace(/"/g, '&quot;')}"></option>`)
    .join('');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => fillManufacturerDatalist());
} else {
  fillManufacturerDatalist();
}
