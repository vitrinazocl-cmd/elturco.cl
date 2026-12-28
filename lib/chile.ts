export interface ChileRegionOption {
  code: string;
  name: string;
  comunas: string[];
}

export const CHILE_REGIONS: ChileRegionOption[] = [
  {
    code: "RM",
    name: "Región Metropolitana de Santiago",
    comunas: [
      "Conchalí",
      "Recoleta",
      "Independencia",
      "Quilicura",
      "Huechuraba",
      "Renca",
      "Santiago",
      "Providencia",
      "Ñuñoa",
      "Las Condes",
      "Vitacura",
      "Lo Barnechea",
      "La Reina",
      "Macul",
      "Peñalolén",
      "La Florida",
      "Puente Alto",
      "San Joaquín",
      "San Miguel",
      "La Cisterna",
      "El Bosque",
      "La Granja",
      "San Ramón",
      "La Pintana",
      "Pedro Aguirre Cerda",
      "Lo Espejo",
      "Estación Central",
      "Quinta Normal",
      "Cerro Navia",
      "Lo Prado",
      "Pudahuel",
      "Maipú",
      "Cerrillos",
      "San Bernardo",
      "Colina",
      "Lampa",
      "Buin",
      "Paine",
      "Peñaflor",
      "Talagante",
      "Padre Hurtado",
      "Melipilla",
    ],
  },
  {
    code: "VS",
    name: "Valparaíso",
    comunas: ["Valparaíso", "Viña del Mar", "Quilpué", "Villa Alemana", "Concón", "San Antonio", "Quillota", "Los Andes", "San Felipe"],
  },
  {
    code: "LI",
    name: "O'Higgins",
    comunas: ["Rancagua", "Machalí", "San Fernando", "Rengo", "Santa Cruz", "Pichilemu"],
  },
  {
    code: "ML",
    name: "Maule",
    comunas: ["Talca", "Curicó", "Linares", "Constitución", "Cauquenes"],
  },
  {
    code: "NB",
    name: "Ñuble",
    comunas: ["Chillán", "Chillán Viejo", "San Carlos", "Bulnes"],
  },
  {
    code: "BI",
    name: "Biobío",
    comunas: ["Concepción", "Talcahuano", "San Pedro de la Paz", "Chiguayante", "Coronel", "Los Ángeles"],
  },
  {
    code: "AR",
    name: "La Araucanía",
    comunas: ["Temuco", "Padre Las Casas", "Villarrica", "Pucón", "Angol"],
  },
  {
    code: "LR",
    name: "Los Ríos",
    comunas: ["Valdivia", "La Unión", "Panguipulli", "Río Bueno"],
  },
  {
    code: "LL",
    name: "Los Lagos",
    comunas: ["Puerto Montt", "Puerto Varas", "Osorno", "Castro", "Ancud"],
  },
  {
    code: "CO",
    name: "Coquimbo",
    comunas: ["La Serena", "Coquimbo", "Ovalle", "Illapel"],
  },
  {
    code: "AN",
    name: "Antofagasta",
    comunas: ["Antofagasta", "Calama", "Tocopilla", "Mejillones"],
  },
  {
    code: "AT",
    name: "Atacama",
    comunas: ["Copiapó", "Vallenar", "Caldera", "Chañaral"],
  },
  {
    code: "TA",
    name: "Tarapacá",
    comunas: ["Iquique", "Alto Hospicio", "Pozo Almonte"],
  },
  {
    code: "AP",
    name: "Arica y Parinacota",
    comunas: ["Arica", "Putre"],
  },
  {
    code: "AI",
    name: "Aysén",
    comunas: ["Coyhaique", "Puerto Aysén"],
  },
  {
    code: "MA",
    name: "Magallanes",
    comunas: ["Punta Arenas", "Puerto Natales"],
  },
];

export function cleanRut(raw: string): string {
  return raw.replace(/[^0-9kK]/g, "").toUpperCase();
}

export function computeRutVerifier(digits: string): string {
  let sum = 0;
  let multiplier = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    sum += Number(digits[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const mod = 11 - (sum % 11);
  if (mod === 11) return "0";
  if (mod === 10) return "K";
  return String(mod);
}

export function validateRut(raw: string): boolean {
  const cleaned = cleanRut(raw);
  if (cleaned.length < 8 || cleaned.length > 9) return false;
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  if (!/^\d+$/.test(body)) return false;
  return computeRutVerifier(body) === dv;
}

export function formatRut(raw: string): string {
  const cleaned = cleanRut(raw);
  if (cleaned.length < 2) return cleaned;
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formattedBody}-${dv}`;
}
