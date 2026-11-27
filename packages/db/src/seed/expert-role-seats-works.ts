import type { LocalizedName } from './types.js';

const seat = (slug: string, en: string, uz: string, ru: string) => {
  const name: LocalizedName = { en, uz, ru };
  return { slug, name };
};

/**
 * The engineering and works roles of the business's 86-role key-expert list
 * (2026-11) that the first fifteen seats did not name, in the list's order.
 */
export const WORKS_ROLE_SEATS: readonly { slug: string; name: LocalizedName }[] = [
  seat(
    'deputy-team-leader',
    'Deputy / Alternate Team Leader',
    'Jamoa rahbari o‘rinbosari',
    'Заместитель руководителя группы',
  ),
  seat(
    'materials-laboratory-engineer',
    'Materials / Laboratory Engineer',
    'Materiallar / Laboratoriya muhandisi',
    'Инженер по материалам / лабораторный инженер',
  ),
  seat(
    'highway-pavement-engineer',
    'Highway / Pavement Engineer',
    'Avtomobil yo‘llari / Yo‘l qoplamasi muhandisi',
    'Инженер по автомобильным дорогам / дорожным одеждам',
  ),
  seat('bridge-engineer', 'Bridge Engineer', 'Ko‘prik muhandisi', 'Инженер по мостам'),
  seat(
    'railway-engineer',
    'Railway Engineer',
    'Temir yo‘l muhandisi',
    'Инженер по железным дорогам',
  ),
  seat(
    'traffic-engineer-transport-planner',
    'Traffic Engineer / Transport Planner',
    'Yo‘l harakati muhandisi / Transport rejalashtiruvchisi',
    'Инженер по организации движения / транспортный планировщик',
  ),
  seat(
    'port-maritime-engineer',
    'Port / Maritime Engineer',
    'Port / Dengiz inshootlari muhandisi',
    'Инженер по портам / морским сооружениям',
  ),
  seat(
    'coastal-engineer',
    'Coastal Engineer',
    'Qirg‘oq inshootlari muhandisi',
    'Инженер по береговым сооружениям',
  ),
  seat('airport-engineer', 'Airport Engineer', 'Aeroport muhandisi', 'Инженер по аэропортам'),
  seat('tunnel-engineer', 'Tunnel Engineer', 'Tunnel muhandisi', 'Инженер по тоннелям'),
  seat(
    'urban-transport-mass-transit-engineer',
    'Urban Transport / Mass Transit (Metro, BRT) Engineer',
    'Shahar transporti / Ommaviy transport (metro, BRT) muhandisi',
    'Инженер по городскому / массовому транспорту (метро, BRT)',
  ),
  seat(
    'road-safety-specialist',
    'Road Safety Specialist',
    'Yo‘l harakati xavfsizligi mutaxassisi',
    'Специалист по безопасности дорожного движения',
  ),
  seat(
    'water-supply-engineer',
    'Water Supply Engineer',
    'Suv ta’minoti muhandisi',
    'Инженер по водоснабжению',
  ),
  seat(
    'wastewater-sewerage-engineer',
    'Wastewater / Sewerage Engineer',
    'Oqova suv / Kanalizatsiya muhandisi',
    'Инженер по сточным водам / канализации',
  ),
  seat(
    'hydraulic-water-resources-engineer',
    'Hydraulic / Water Resources Engineer',
    'Gidrotexnika / Suv resurslari muhandisi',
    'Инженер-гидротехник / инженер по водным ресурсам',
  ),
  seat('hydrologist', 'Hydrologist', 'Gidrolog', 'Гидролог'),
  seat('hydrogeologist', 'Hydrogeologist', 'Gidrogeolog', 'Гидрогеолог'),
  seat(
    'irrigation-drainage-engineer',
    'Irrigation & Drainage Engineer',
    'Irrigatsiya va drenaj muhandisi',
    'Инженер по ирригации и дренажу',
  ),
  seat('dam-engineer', 'Dam Engineer', 'To‘g‘on muhandisi', 'Инженер по плотинам'),
  seat(
    'hydropower-engineer',
    'Hydropower Engineer',
    'Gidroenergetika muhandisi',
    'Инженер-гидроэнергетик',
  ),
  seat(
    'river-flood-management-engineer',
    'River / Flood Management Engineer',
    'Daryo / Suv toshqinlarini boshqarish muhandisi',
    'Инженер по рекам / управлению паводками',
  ),
  seat(
    'non-revenue-water-specialist',
    'Non-Revenue Water (NRW) Specialist',
    'Daromad keltirmaydigan suv (NRW) mutaxassisi',
    'Специалист по неучтённой воде (NRW)',
  ),
  seat(
    'power-systems-engineer',
    'Power Systems (Generation) Engineer',
    'Energetika tizimlari (generatsiya) muhandisi',
    'Инженер по энергосистемам (генерация)',
  ),
  seat(
    'transmission-distribution-engineer',
    'Transmission & Distribution Engineer',
    'Elektr uzatish va taqsimlash muhandisi',
    'Инженер по передаче и распределению электроэнергии',
  ),
  seat(
    'scada-instrumentation-control-engineer',
    'SCADA / Instrumentation & Control Engineer',
    'SCADA / Nazorat-o‘lchov va avtomatika muhandisi',
    'Инженер SCADA / КИПиА',
  ),
  seat(
    'renewable-energy-engineer',
    'Renewable Energy Engineer (Solar/Wind)',
    'Qayta tiklanuvchi energiya muhandisi (quyosh/shamol)',
    'Инженер по возобновляемой энергетике (солнце/ветер)',
  ),
  seat(
    'energy-efficiency-specialist',
    'Energy Efficiency Specialist',
    'Energiya samaradorligi mutaxassisi',
    'Специалист по энергоэффективности',
  ),
  seat(
    'energy-economist-tariff-specialist',
    'Energy Sector Economist / Tariff Specialist',
    'Energetika sohasi iqtisodchisi / Tariflar mutaxassisi',
    'Экономист энергетического сектора / специалист по тарифам',
  ),
  seat(
    'commissioning-specialist',
    'Commissioning Specialist',
    'Ishga tushirish-sozlash mutaxassisi',
    'Специалист по пусконаладке',
  ),
  seat(
    'urban-planner',
    'Urban Planner',
    'Shaharsozlik rejalashtiruvchisi',
    'Градостроитель / городской планировщик',
  ),
  seat(
    'landscape-architect',
    'Landscape Architect',
    'Landshaft arxitektori',
    'Ландшафтный архитектор',
  ),
  seat(
    'municipal-engineer',
    'Municipal Engineer',
    'Kommunal infratuzilma muhandisi',
    'Инженер по коммунальной инфраструктуре',
  ),
  seat(
    'solid-waste-management-engineer',
    'Solid Waste Management Engineer',
    'Qattiq maishiy chiqindilarni boshqarish muhandisi',
    'Инженер по обращению с твёрдыми отходами',
  ),
  seat('engineering-geologist', 'Engineering Geologist', 'Muhandis-geolog', 'Инженер-геолог'),
  seat(
    'seismic-engineering-specialist',
    'Seismic Engineering Specialist',
    'Seysmik muhandislik mutaxassisi',
    'Специалист по сейсмостойкому строительству',
  ),
  seat(
    'rural-infrastructure-engineer',
    'Rural Infrastructure Engineer',
    'Qishloq infratuzilmasi muhandisi',
    'Инженер по сельской инфраструктуре',
  ),
  seat(
    'agricultural-engineer',
    'Agricultural Engineer',
    'Qishloq xo‘jaligi muhandisi',
    'Инженер сельского хозяйства',
  ),
];
