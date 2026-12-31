export type RarityId =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic'
  | 'glacial_relic';

export interface RarityDef {
  id: RarityId;
  label: string;
  order: number;
  color: string;
}

export const RARITY_TIERS: readonly RarityDef[] = [
  { id: 'common', label: 'Comun', order: 1, color: '#9ca3af' },
  { id: 'uncommon', label: 'Neobișnuit', order: 2, color: '#22c55e' },
  { id: 'rare', label: 'Rar', order: 3, color: '#3b82f6' },
  { id: 'epic', label: 'Epic', order: 4, color: '#a855f7' },
  { id: 'legendary', label: 'Legendar', order: 5, color: '#f59e0b' },
  { id: 'mythic', label: 'Mitic', order: 6, color: '#ef4444' },
  { id: 'glacial_relic', label: 'Relicvă Glaciară', order: 7, color: '#38bdf8' },
] as const;

export type RpgClassId = 'warden' | 'berserker' | 'mage' | 'ranger' | 'alchemist';
export type RpgAbilityType = 'active' | 'passive' | 'ultimate';

export const RPG_CLASS_IDS = ['warden', 'berserker', 'mage', 'ranger', 'alchemist'] as const;
export const MAX_ABILITY_RANK = 5;
export const XP_PER_LEVEL = 500;

export interface RpgStatsDto {
  hp: number;
  defense: number;
  strength: number;
  critChance: number;
  mana: number;
  speed: number;
}

export interface RpgAbilityDef {
  id: string;
  name: string;
  type: RpgAbilityType;
  manaCost: number;
  cooldownSec: number;
  unlockLevel: number;
  description: string;
  maxRank: number;
}

export interface RpgSpecializationDef {
  id: string;
  name: string;
  focus: string;
  description: string;
}

export interface SkillTreeNodeDef {
  id: string;
  name: string;
  x: number;
  y: number;
  parentIds: string[];
  branch: string;
  tier: number;
  maxRank: number;
  cooldownSec: number;
  manaCost: number;
  unlockLevel: number;
  description: string;
}

export interface RpgClassDef {
  id: RpgClassId;
  name: string;
  role: string;
  description: string;
  baseStats: RpgStatsDto;
  specializations: [RpgSpecializationDef, RpgSpecializationDef];
  abilities: RpgAbilityDef[];
  skillTree: SkillTreeNodeDef[];
}

export const RPG_CLASSES: readonly RpgClassDef[] = [
  {
    id: 'warden',
    name: 'Gardian Glaciar',
    role: 'Tank',
    description:
      'Apărător neclintit al ghețurilor veșnice. Excelent la absorbirea daunelor, controlul mulțimilor și protejarea aliaților cu scuturi criogenice.',
    baseStats: { hp: 185, defense: 95, strength: 45, critChance: 10, mana: 85, speed: 95 },
    specializations: [
      {
        id: 'bastion-criogenic',
        name: 'Bastion Criogenic',
        focus: 'Scuturi și absorbție',
        description: 'Maximizează rezistența, scuturile de gheață și protecția grupului.',
      },
      {
        id: 'juggernaut-boreal',
        name: 'Juggernaut Boreal',
        focus: 'Control de zonă',
        description: 'Îngheață și încetinește inamicii din jur prin șocuri glaciare.',
      },
    ],
    abilities: [
      {
        id: 'frost-bulwark',
        name: 'Bastion de Gheață',
        type: 'active',
        manaCost: 20,
        cooldownSec: 12,
        unlockLevel: 1,
        description: 'Ridică un scut de gheață care absoarbe daunele primite timp de 6 secunde.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'permafrost-slam',
        name: 'Lovitură de Permafrost',
        type: 'active',
        manaCost: 30,
        cooldownSec: 16,
        unlockLevel: 3,
        description: 'Lovește solul și îngheață inamicii din jur, încetinindu-i cu daune de zonă.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'cryo-aegis',
        name: 'Egidă Criogenică',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        unlockLevel: 1,
        description: 'Regenerează pasiv scutul criogenic și crește rezistența la lovituri critice.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'fortress-of-winter',
        name: 'Fortăreața Iernii',
        type: 'ultimate',
        manaCost: 60,
        cooldownSec: 65,
        unlockLevel: 10,
        description: 'Invocă o cupolă glacială care reduce daunele aliaților din interior cu 45% timp de 8 secunde.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
    skillTree: [
      {
        id: 'warden-root',
        name: 'Piele de Gheață',
        x: 2,
        y: 0,
        parentIds: [],
        branch: 'core',
        tier: 1,
        maxRank: 5,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 1,
        description: 'Crește viața maximă și armura de bază.',
      },
      {
        id: 'warden-bastion-1',
        name: 'Scut Întărit',
        x: 1,
        y: 1,
        parentIds: ['warden-root'],
        branch: 'bastion-criogenic',
        tier: 2,
        maxRank: 5,
        cooldownSec: 12,
        manaCost: 20,
        unlockLevel: 4,
        description: 'Îmbunătățește absorbția Bastionului de Gheață cu +15% per rang.',
      },
      {
        id: 'warden-bastion-2',
        name: 'Voință Neclintită',
        x: 1,
        y: 2,
        parentIds: ['warden-bastion-1'],
        branch: 'bastion-criogenic',
        tier: 3,
        maxRank: 3,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 8,
        description: 'Oferă imunitate scurtă la knockback și reduce daunele magice.',
      },
      {
        id: 'warden-jugg-1',
        name: 'Undă Glacială',
        x: 3,
        y: 1,
        parentIds: ['warden-root'],
        branch: 'juggernaut-boreal',
        tier: 2,
        maxRank: 5,
        cooldownSec: 16,
        manaCost: 30,
        unlockLevel: 4,
        description: 'Mărește raza Loviturii de Permafrost și durata înghețului.',
      },
      {
        id: 'warden-jugg-2',
        name: 'Atracția Ghețarului',
        x: 3,
        y: 2,
        parentIds: ['warden-jugg-1'],
        branch: 'juggernaut-boreal',
        tier: 3,
        maxRank: 3,
        cooldownSec: 18,
        manaCost: 25,
        unlockLevel: 8,
        description: 'Provoacă inamicii din jur să te atace și le scade puterea de atac.',
      },
      {
        id: 'warden-ult',
        name: 'Fortăreața Iernii',
        x: 2,
        y: 3,
        parentIds: ['warden-bastion-2', 'warden-jugg-2'],
        branch: 'ultimate',
        tier: 4,
        maxRank: 3,
        cooldownSec: 65,
        manaCost: 60,
        unlockLevel: 12,
        description: 'Deblochează și amplifică suprema Fortăreața Iernii.',
      },
    ],
  },
  {
    id: 'berserker',
    name: 'Berserker de Jar',
    role: 'Melee DPS',
    description:
      'Războinic al jarului vulcanic specializat în daune fizice devastatoare, atacuri rapide și execuții critice la distanță mică.',
    baseStats: { hp: 135, defense: 45, strength: 98, critChance: 28, mana: 60, speed: 112 },
    specializations: [
      {
        id: 'furie-vulcanica',
        name: 'Furie Vulcanică',
        focus: 'Daune explozive',
        description: 'Concentrează mânia în lovituri critice și execuții rapide.',
      },
      {
        id: 'vant-de-cenusa',
        name: 'Vânt de Cenușă',
        focus: 'Mobilitate și sângerare',
        description: 'Salturi agresive și atacuri circulare împotriva grupurilor de inamici.',
      },
    ],
    abilities: [
      {
        id: 'molten-cleave',
        name: 'Despicare Incandescentă',
        type: 'active',
        manaCost: 15,
        cooldownSec: 8,
        unlockLevel: 1,
        description: 'Lovitură circulară aprinsă care arde și rănește toți inamicii din față.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'ash-leap',
        name: 'Salt de Cenușă',
        type: 'active',
        manaCost: 20,
        cooldownSec: 10,
        unlockLevel: 3,
        description: 'Salt exploziv spre țintă care lasă în urmă o undă de jar.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'bloodlust-surge',
        name: 'Val de Furie',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        unlockLevel: 1,
        description: 'Crește forța și șansa de lovitură critică atunci când viața scade sub 50%.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'inferno-execution',
        name: 'Execuție Infernală',
        type: 'ultimate',
        manaCost: 45,
        cooldownSec: 55,
        unlockLevel: 10,
        description: 'Lovitură finală cu daune critice masive împotriva inamicilor slăbiți.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
    skillTree: [
      {
        id: 'berserker-root',
        name: 'Sânge Fierbinte',
        x: 2,
        y: 0,
        parentIds: [],
        branch: 'core',
        tier: 1,
        maxRank: 5,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 1,
        description: 'Crește forța fizică și viteza de atac.',
      },
      {
        id: 'berserker-furie-1',
        name: 'Lovitură Sângeroasă',
        x: 1,
        y: 1,
        parentIds: ['berserker-root'],
        branch: 'furie-vulcanica',
        tier: 2,
        maxRank: 5,
        cooldownSec: 8,
        manaCost: 15,
        unlockLevel: 4,
        description: 'Crește daunele critice ale Despicării Incandescente.',
      },
      {
        id: 'berserker-furie-2',
        name: 'Frenezie Neîmblânzită',
        x: 1,
        y: 2,
        parentIds: ['berserker-furie-1'],
        branch: 'furie-vulcanica',
        tier: 3,
        maxRank: 3,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 8,
        description: 'Fiecare eliminare reduce timpii de reîncărcare cu 2 secunde.',
      },
      {
        id: 'berserker-cenusa-1',
        name: 'Impact Vulcanic',
        x: 3,
        y: 1,
        parentIds: ['berserker-root'],
        branch: 'vant-de-cenusa',
        tier: 2,
        maxRank: 5,
        cooldownSec: 10,
        manaCost: 20,
        unlockLevel: 4,
        description: 'Saltul de Cenușă aplică arsuri continue tuturor inamicilor atinși.',
      },
      {
        id: 'berserker-cenusa-2',
        name: 'Vârtej de Jar',
        x: 3,
        y: 2,
        parentIds: ['berserker-cenusa-1'],
        branch: 'vant-de-cenusa',
        tier: 3,
        maxRank: 3,
        cooldownSec: 14,
        manaCost: 25,
        unlockLevel: 8,
        description: 'Permite o a doua activare rapidă cu daune de zonă.',
      },
      {
        id: 'berserker-ult',
        name: 'Execuție Infernală',
        x: 2,
        y: 3,
        parentIds: ['berserker-furie-2', 'berserker-cenusa-2'],
        branch: 'ultimate',
        tier: 4,
        maxRank: 3,
        cooldownSec: 55,
        manaCost: 45,
        unlockLevel: 12,
        description: 'Amplifică pragul de execuție și daunele ultimei lovituri.',
      },
    ],
  },
  {
    id: 'mage',
    name: 'Mag al Gheții',
    role: 'Magic DPS',
    description:
      'Arhimag al furtunii arctice cu rezervă uriașă de mană, capabil să spulbere valuri întregi de inamici prin vrăji elementale.',
    baseStats: { hp: 100, defense: 30, strength: 35, critChance: 20, mana: 210, speed: 102 },
    specializations: [
      {
        id: 'furtuna-arctica',
        name: 'Furtună Arctică',
        focus: 'Daune de zonă',
        description: 'Controlează câmpul de luptă prin viscole și explozii de gheață.',
      },
      {
        id: 'cristal-arcanic',
        name: 'Cristal Arcanic',
        focus: 'Precizie și penetrare',
        description: 'Sulițe de gheață concentrate cu regenerare rapidă de mană.',
      },
    ],
    abilities: [
      {
        id: 'ice-lance',
        name: 'Suliță de Gheață',
        type: 'active',
        manaCost: 18,
        cooldownSec: 4,
        unlockLevel: 1,
        description: 'Lansează o suliță de gheață ascuțită care străpunge armura adversarului.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'blink-step',
        name: 'Pas Arcanic',
        type: 'active',
        manaCost: 25,
        cooldownSec: 9,
        unlockLevel: 3,
        description: 'Teleportare scurtă printr-un vârtej arcanic pentru eschivă instantanee.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'arcane-tempest',
        name: 'Furtună Arcanică',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        unlockLevel: 1,
        description: 'Amplifică regenerarea de mană și puterea vrăjilor după fiecare lovitură.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'blizzard-nova',
        name: 'Novă de Viscol',
        type: 'ultimate',
        manaCost: 65,
        cooldownSec: 60,
        unlockLevel: 10,
        description: 'Declanșează un viscol localizat ce îngheață și sfâșie inamicii din zonă.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
    skillTree: [
      {
        id: 'mage-root',
        name: 'Izvor de Mană',
        x: 2,
        y: 0,
        parentIds: [],
        branch: 'core',
        tier: 1,
        maxRank: 5,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 1,
        description: 'Crește rezerva maximă de mană și regenerarea pasivă.',
      },
      {
        id: 'mage-furtuna-1',
        name: 'Ger Pătrunzător',
        x: 1,
        y: 1,
        parentIds: ['mage-root'],
        branch: 'furtuna-arctica',
        tier: 2,
        maxRank: 5,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 4,
        description: 'Vrăjile de gheață aplică încetinire cumulativă.',
      },
      {
        id: 'mage-furtuna-2',
        name: 'Explozie de Chiciură',
        x: 1,
        y: 2,
        parentIds: ['mage-furtuna-1'],
        branch: 'furtuna-arctica',
        tier: 3,
        maxRank: 3,
        cooldownSec: 12,
        manaCost: 30,
        unlockLevel: 8,
        description: 'Inamicii înghețați explodează la eliminare, rănind țintele apropiate.',
      },
      {
        id: 'mage-cristal-1',
        name: 'Cioburi Duble',
        x: 3,
        y: 1,
        parentIds: ['mage-root'],
        branch: 'cristal-arcanic',
        tier: 2,
        maxRank: 5,
        cooldownSec: 4,
        manaCost: 18,
        unlockLevel: 4,
        description: 'Sulița de Gheață are șansă să lanseze un al doilea proiectil.',
      },
      {
        id: 'mage-cristal-2',
        name: 'Rezonanță Glacială',
        x: 3,
        y: 2,
        parentIds: ['mage-cristal-1'],
        branch: 'cristal-arcanic',
        tier: 3,
        maxRank: 3,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 8,
        description: 'Loviturile critice cu vrăji returnează 20% din mana consumată.',
      },
      {
        id: 'mage-ult',
        name: 'Novă de Viscol',
        x: 2,
        y: 3,
        parentIds: ['mage-furtuna-2', 'mage-cristal-2'],
        branch: 'ultimate',
        tier: 4,
        maxRank: 3,
        cooldownSec: 60,
        manaCost: 65,
        unlockLevel: 12,
        description: 'Extinde durata și intensitatea Novei de Viscol.',
      },
    ],
  },
  {
    id: 'ranger',
    name: 'Vânător din Umbre',
    role: 'Ranged DPS',
    description:
      'Vânător agil al pădurilor boreale, maestru al arcului, al vitezei de mișcare și al ambuscadelor critice de la distanță.',
    baseStats: { hp: 112, defense: 38, strength: 74, critChance: 35, mana: 90, speed: 140 },
    specializations: [
      {
        id: 'tinta-fantoma',
        name: 'Țintă Fantomă',
        focus: 'Săgeți critice',
        description: 'Lovituri de precizie la distanță mare cu penetrare de armură.',
      },
      {
        id: 'stapanul-capcanelor',
        name: 'Stăpânul Capcanelor',
        focus: 'Control și mobilitate',
        description: 'Capcane de brumă și eschive rapide pentru lupte tactice.',
      },
    ],
    abilities: [
      {
        id: 'piercing-volley',
        name: 'Salvă Străpungătoare',
        type: 'active',
        manaCost: 20,
        cooldownSec: 7,
        unlockLevel: 1,
        description: 'Trage o salvă rapidă de săgeți care trec prin mai multe ținte aliniate.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'frost-trap',
        name: 'Capcană de Brumă',
        type: 'active',
        manaCost: 22,
        cooldownSec: 14,
        unlockLevel: 3,
        description: 'Plasează o capcană de brumă care imobilizează inamicii la contact.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'phantom-arrow',
        name: 'Săgeată Spectrală',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        unlockLevel: 1,
        description: 'Fiecare a patra săgeată devine spectrală, ignorând o parte din apărare.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'eclipse-barrage',
        name: 'Baraj al Eclipsei',
        type: 'ultimate',
        manaCost: 50,
        cooldownSec: 55,
        unlockLevel: 10,
        description: 'Plouă o furtună de săgeți umbrite pe zona țintită timp de 4 secunde.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
    skillTree: [
      {
        id: 'ranger-root',
        name: 'Pas Ușor',
        x: 2,
        y: 0,
        parentIds: [],
        branch: 'core',
        tier: 1,
        maxRank: 5,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 1,
        description: 'Crește viteza de mișcare și șansa de lovitură critică.',
      },
      {
        id: 'ranger-tinta-1',
        name: 'Ochi de Vultur',
        x: 1,
        y: 1,
        parentIds: ['ranger-root'],
        branch: 'tinta-fantoma',
        tier: 2,
        maxRank: 5,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 4,
        description: 'Mărește daunele cu arcul proporțional cu distanța până la țintă.',
      },
      {
        id: 'ranger-tinta-2',
        name: 'Săgeată Perforantă',
        x: 1,
        y: 2,
        parentIds: ['ranger-tinta-1'],
        branch: 'tinta-fantoma',
        tier: 3,
        maxRank: 3,
        cooldownSec: 7,
        manaCost: 20,
        unlockLevel: 8,
        description: 'Salva Străpungătoare ignoră 25% din apărarea țintelor.',
      },
      {
        id: 'ranger-capcane-1',
        name: 'Capcană Înghețată',
        x: 3,
        y: 1,
        parentIds: ['ranger-root'],
        branch: 'stapanul-capcanelor',
        tier: 2,
        maxRank: 5,
        cooldownSec: 14,
        manaCost: 22,
        unlockLevel: 4,
        description: 'Capcana de Brumă durează mai mult și reduce apărarea țintei.',
      },
      {
        id: 'ranger-capcane-2',
        name: 'Fugă prin Umbre',
        x: 3,
        y: 2,
        parentIds: ['ranger-capcane-1'],
        branch: 'stapanul-capcanelor',
        tier: 3,
        maxRank: 3,
        cooldownSec: 8,
        manaCost: 15,
        unlockLevel: 8,
        description: 'Oferă un salt înapoi și camuflaj scurt de 2 secunde.',
      },
      {
        id: 'ranger-ult',
        name: 'Baraj al Eclipsei',
        x: 2,
        y: 3,
        parentIds: ['ranger-tinta-2', 'ranger-capcane-2'],
        branch: 'ultimate',
        tier: 4,
        maxRank: 3,
        cooldownSec: 55,
        manaCost: 50,
        unlockLevel: 12,
        description: 'Crește aria și numărul săgeților din Barajul Eclipsei.',
      },
    ],
  },
  {
    id: 'alchemist',
    name: 'Alchimist Nordic',
    role: 'Support',
    description:
      'Creator de poțiuni runice și elixire rare. Echilibrat în luptă, aduce vindecare echipei, scuturi alchimice și amplificări tactice.',
    baseStats: { hp: 130, defense: 60, strength: 52, critChance: 16, mana: 145, speed: 108 },
    specializations: [
      {
        id: 'tamaduitor-runic',
        name: 'Tămăduitor Runic',
        focus: 'Vindecare și curățare',
        description: 'Reface viața aliaților și elimină efectele negative din luptă.',
      },
      {
        id: 'maestru-elixire',
        name: 'Maestru al Elixirelor',
        focus: 'Amplificări și debuff-uri',
        description: 'Slăbește inamicii cu fiole criogenice și sporește eficiența echipei.',
      },
    ],
    abilities: [
      {
        id: 'healing-elixir',
        name: 'Elixir Tămăduitor',
        type: 'active',
        manaCost: 28,
        cooldownSec: 12,
        unlockLevel: 1,
        description: 'Aruncă o fiolă vindecătoare ce reface viața utilizatorului și a aliaților.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'frost-vial',
        name: 'Fiolă Criogenică',
        type: 'active',
        manaCost: 20,
        cooldownSec: 9,
        unlockLevel: 3,
        description: 'Fiola criogenică reduce armura țintei și aplică efectul de îngheț.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'philosophers-aura',
        name: 'Aura Alchimistului',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        unlockLevel: 1,
        description: 'Emană o aură alchimică ce crește regenerarea și eficiența poțiunilor.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'sanctuary-brew',
        name: 'Sanctuarul Elixirelor',
        type: 'ultimate',
        manaCost: 60,
        cooldownSec: 65,
        unlockLevel: 10,
        description: 'Creează o zonă runică timp de 10 secunde care vindecă aliații și le sporește daunele cu 20%.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
    skillTree: [
      {
        id: 'alchemist-root',
        name: 'Cunoaștere Alchimică',
        x: 2,
        y: 0,
        parentIds: [],
        branch: 'core',
        tier: 1,
        maxRank: 5,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 1,
        description: 'Mărește puterea de vindecare și durata efectelor benefice.',
      },
      {
        id: 'alchemist-heal-1',
        name: 'Infuzie Vitală',
        x: 1,
        y: 1,
        parentIds: ['alchemist-root'],
        branch: 'tamaduitor-runic',
        tier: 2,
        maxRank: 5,
        cooldownSec: 12,
        manaCost: 28,
        unlockLevel: 4,
        description: 'Elixirul Tămăduitor lasă și o regenerare continuă de 4 secunde.',
      },
      {
        id: 'alchemist-heal-2',
        name: 'Purificare Nordică',
        x: 1,
        y: 2,
        parentIds: ['alchemist-heal-1'],
        branch: 'tamaduitor-runic',
        tier: 3,
        maxRank: 3,
        cooldownSec: 18,
        manaCost: 24,
        unlockLevel: 8,
        description: 'Elimină efectele de otravă, arsuri și încetinire de pe aliați.',
      },
      {
        id: 'alchemist-elixir-1',
        name: 'Acid Glacial',
        x: 3,
        y: 1,
        parentIds: ['alchemist-root'],
        branch: 'maestru-elixire',
        tier: 2,
        maxRank: 5,
        cooldownSec: 9,
        manaCost: 20,
        unlockLevel: 4,
        description: 'Fiola Criogenică scade suplimentar rezistența țintei.',
      },
      {
        id: 'alchemist-elixir-2',
        name: 'Catalizator Runic',
        x: 3,
        y: 2,
        parentIds: ['alchemist-elixir-1'],
        branch: 'maestru-elixire',
        tier: 3,
        maxRank: 3,
        cooldownSec: 0,
        manaCost: 0,
        unlockLevel: 8,
        description: 'Sporește efectul tuturor poțiunilor consumate de grup.',
      },
      {
        id: 'alchemist-ult',
        name: 'Sanctuarul Elixirelor',
        x: 2,
        y: 3,
        parentIds: ['alchemist-heal-2', 'alchemist-elixir-2'],
        branch: 'ultimate',
        tier: 4,
        maxRank: 3,
        cooldownSec: 65,
        manaCost: 60,
        unlockLevel: 12,
        description: 'Amplifică vindecarea și durata Sanctuarului Elixirelor.',
      },
    ],
  },
];

export type ProfessionId =
  | 'miner'
  | 'fierar'
  | 'herbalist'
  | 'alchimist'
  | 'tamplar'
  | 'bucatar';

export interface ProfessionRecipeDef {
  id: string;
  name: string;
  requiredLevel: number;
  materials: Array<{ item: string; quantity: number }>;
  output: { item: string; rarity: RarityId; quantity: number };
}

export interface ProfessionDef {
  id: ProfessionId;
  name: string;
  role: string;
  description: string;
  bonuses: string[];
  materials: string[];
  exclusiveProducts: string[];
  recipes: ProfessionRecipeDef[];
}

export const PROFESSIONS: readonly ProfessionDef[] = [
  {
    id: 'miner',
    name: 'Miner',
    role: 'Extracție și minereuri',
    description: 'Extrage minereuri rare, cristale glaciale și fragmente runice din adâncurile hărții.',
    bonuses: ['+15% șansă de minereu dublu', 'Acces la filoane de Cristal Glacial'],
    materials: ['Minereu de Fier', 'Cristal Glacial', 'Obsidian Runic'],
    exclusiveProducts: ['Lingou de Gheață Pură', 'Nucleu de Cuarț Boreal'],
    recipes: [
      {
        id: 'miner-lingou-gheata',
        name: 'Rafinare Lingou de Gheață Pură',
        requiredLevel: 5,
        materials: [
          { item: 'Cristal Glacial', quantity: 4 },
          { item: 'Minereu de Fier', quantity: 2 },
        ],
        output: { item: 'Lingou de Gheață Pură', rarity: 'rare', quantity: 1 },
      },
    ],
  },
  {
    id: 'fierar',
    name: 'Fierar',
    role: 'Arme și armuri',
    description: 'Forjează arme, armuri și întăriri runice cu statistici superioare.',
    bonuses: ['+10% durabilitate la obiectele forjate', 'Deblochează gravuri runice'],
    materials: ['Lingou de Gheață Pură', 'Oțel Nordic', 'Cărbune Vulcanic'],
    exclusiveProducts: ['Sabie Runică de Nord', 'Platoșă de Permafrost'],
    recipes: [
      {
        id: 'fierar-sabie-runica',
        name: 'Forjare Sabie Runică de Nord',
        requiredLevel: 10,
        materials: [
          { item: 'Lingou de Gheață Pură', quantity: 3 },
          { item: 'Oțel Nordic', quantity: 4 },
        ],
        output: { item: 'Sabie Runică de Nord', rarity: 'epic', quantity: 1 },
      },
    ],
  },
  {
    id: 'herbalist',
    name: 'Herbalist',
    role: 'Plante și esențe',
    description: 'Culege ierburi arctice, flori de brumă și ciuperci bioluminescente.',
    bonuses: ['+20% recoltă de plante rare', 'Recunoaște noduri ascunse de plante'],
    materials: ['Floare de Brumă', 'Rădăcină Boreală', 'Muşchi Criogenic'],
    exclusiveProducts: ['Esență de Brumă Pură', 'Extract de Rădăcină Boreală'],
    recipes: [
      {
        id: 'herbalist-esenta-bruma',
        name: 'Distilare Esență de Brumă Pură',
        requiredLevel: 4,
        materials: [
          { item: 'Floare de Brumă', quantity: 5 },
          { item: 'Muşchi Criogenic', quantity: 2 },
        ],
        output: { item: 'Esență de Brumă Pură', rarity: 'uncommon', quantity: 2 },
      },
    ],
  },
  {
    id: 'alchimist',
    name: 'Alchimist',
    role: 'Poțiuni și elixire',
    description: 'Prepară poțiuni de luptă, elixire de regenerare și catalizatori pentru temnițe.',
    bonuses: ['+25% durată la poțiunile preparate', 'Șansă de a produce o fiolă suplimentară'],
    materials: ['Esență de Brumă Pură', 'Praf de Cristal', 'Apă de Ghețar'],
    exclusiveProducts: ['Elixir al Nordului', 'Tonic de Rezistență la Ger'],
    recipes: [
      {
        id: 'alchimist-elixir-nord',
        name: 'Preparare Elixir al Nordului',
        requiredLevel: 8,
        materials: [
          { item: 'Esență de Brumă Pură', quantity: 2 },
          { item: 'Apă de Ghețar', quantity: 1 },
        ],
        output: { item: 'Elixir al Nordului', rarity: 'rare', quantity: 2 },
      },
    ],
  },
  {
    id: 'tamplar',
    name: 'Tâmplar',
    role: 'Lemn, arcuri și mobilier',
    description: 'Prelucrează lemnul boreal în arcuri runice, scuturi ușoare și elemente de bază.',
    bonuses: ['+15% eficiență la prelucrarea lemnului', 'Creează arcuri și cufere întărite'],
    materials: ['Lemn de Molid Boreal', 'Rășină Înghețată', 'Sfoară Împletită'],
    exclusiveProducts: ['Arc de Molid Runic', 'Cufăr Întărit de Breaslă'],
    recipes: [
      {
        id: 'tamplar-arc-runic',
        name: 'Construire Arc de Molid Runic',
        requiredLevel: 6,
        materials: [
          { item: 'Lemn de Molid Boreal', quantity: 4 },
          { item: 'Rășină Înghețată', quantity: 2 },
        ],
        output: { item: 'Arc de Molid Runic', rarity: 'rare', quantity: 1 },
      },
    ],
  },
  {
    id: 'bucatar',
    name: 'Bucătar',
    role: 'Hrană și festinuri',
    description: 'Gătește preparate nordice care oferă bonusuri de regenerare, rezistență și energie.',
    bonuses: ['+20% saturație la preparatele gătite', 'Poate pregăti festinuri pentru grup'],
    materials: ['Somon Arctic', 'Fructe de Pădure Înghețate', 'Condimente de Munte'],
    exclusiveProducts: ['Festin al Ghețarului', 'Supă Caldă de Munte'],
    recipes: [
      {
        id: 'bucatar-festin-ghetar',
        name: 'Pregătire Festin al Ghețarului',
        requiredLevel: 7,
        materials: [
          { item: 'Somon Arctic', quantity: 3 },
          { item: 'Fructe de Pădure Înghețate', quantity: 4 },
        ],
        output: { item: 'Festin al Ghețarului', rarity: 'rare', quantity: 1 },
      },
    ],
  },
];

export interface RpgCollectionDef {
  id: string;
  name: string;
  category: string;
  goals: number[];
  rewardText: string;
}

export const RPG_COLLECTIONS: readonly RpgCollectionDef[] = [
  {
    id: 'combat-dungeons',
    name: 'Explorator de Temnițe',
    category: 'Luptă',
    goals: [5, 15, 30, 50, 100],
    rewardText: '+1 Punct Abilitate & Cufăr Rar',
  },
  {
    id: 'combat-bosses',
    name: 'Vânător de Boși',
    category: 'Luptă',
    goals: [3, 10, 25, 50, 100],
    rewardText: '+5% Crit & Relicvă Glaciară',
  },
  {
    id: 'mining-frost-ores',
    name: 'Minereuri Glaciale',
    category: 'Minerit',
    goals: [25, 75, 150, 300, 600],
    rewardText: '+10 Apărare & Târnăcop Runic',
  },
  {
    id: 'alchemy-nordic-brews',
    name: 'Elixire Nordice',
    category: 'Alchimie',
    goals: [10, 25, 60, 120, 250],
    rewardText: '+15 Mană & Bonus Alchimic',
  },
  {
    id: 'economy-ice-market',
    name: 'Negustor al Nordului',
    category: 'Economie',
    goals: [5, 15, 40, 80, 150],
    rewardText: 'Titlu Negustor Boreal & Taxe Reduse',
  },
  {
    id: 'exploration-peaks',
    name: 'Vârfurile Înghețate',
    category: 'Explorare',
    goals: [5, 12, 25, 50, 100],
    rewardText: '+5 Viteză & Titlu Arctic',
  },
];

export interface RpgLootEntry {
  name: string;
  rarity: RarityId;
  mcItem: string;
}

export interface RpgDungeonDef {
  id: string;
  name: string;
  bossName: string;
  difficulty: 'normal' | 'eroic' | 'mitic';
  partySize: string;
  recommendedLevel: number;
  rewardGalbeni: number;
  rewardXp: number;
  mechanics: string[];
  lootPool: RpgLootEntry[];
}

export const RPG_DUNGEONS: readonly RpgDungeonDef[] = [
  {
    id: 'frost-cavern',
    name: 'Caverna Înghețată',
    bossName: 'Yetiul de Cristal',
    difficulty: 'normal',
    partySize: '1-4 jucători',
    recommendedLevel: 1,
    rewardGalbeni: 350,
    rewardXp: 180,
    mechanics: ['Stalactite care cad periodic', 'Zonă de ger ce încetinește mișcarea'],
    lootPool: [
      { name: 'Cască din Gheață Runică', rarity: 'rare', mcItem: 'diamond_helmet' },
      { name: 'Colț de Yeti Înghețat', rarity: 'rare', mcItem: 'prismarine_shard' },
      { name: 'Mantia Viforului', rarity: 'epic', mcItem: 'elytra' },
    ],
  },
  {
    id: 'obsidian-crypt',
    name: 'Cripta de Obsidian',
    bossName: 'Cavalerul de Cenușă',
    difficulty: 'eroic',
    partySize: '2-5 jucători',
    recommendedLevel: 5,
    rewardGalbeni: 750,
    rewardXp: 340,
    mechanics: ['Valuri de scheleți încinși', 'Scut de obsidian ce necesită întrerupere'],
    lootPool: [
      { name: 'Sabia Jarului Negru', rarity: 'rare', mcItem: 'diamond_sword' },
      { name: 'Platoșă de Obsidian Runic', rarity: 'epic', mcItem: 'netherite_chestplate' },
      { name: 'Nucleu Vulcanic', rarity: 'legendary', mcItem: 'nether_star' },
    ],
  },
  {
    id: 'glacial-citadel',
    name: 'Citadela Glacială',
    bossName: 'Arhontele Boreal',
    difficulty: 'eroic',
    partySize: '3-5 jucători',
    recommendedLevel: 10,
    rewardGalbeni: 1400,
    rewardXp: 580,
    mechanics: ['Stâlpi de cristal care vindecă boșul', 'Furtună de zăpadă în faza a doua'],
    lootPool: [
      { name: 'Tridentul Furtunii Arctice', rarity: 'epic', mcItem: 'trident' },
      { name: 'Coroana Arhontelui', rarity: 'legendary', mcItem: 'netherite_helmet' },
      { name: 'Inima Ghețarului', rarity: 'mythic', mcItem: 'heart_of_the_sea' },
    ],
  },
  {
    id: 'ember-throne',
    name: 'Tronul de Jar',
    bossName: 'Dragonul de Bazalt',
    difficulty: 'mitic',
    partySize: '4-6 jucători',
    recommendedLevel: 15,
    rewardGalbeni: 2500,
    rewardXp: 950,
    mechanics: ['Suflu de magmă pe benzi', 'Fază aeriană cu meteoriți'],
    lootPool: [
      { name: 'Secera Infernală', rarity: 'legendary', mcItem: 'netherite_sword' },
      { name: 'Totemul Phoenixului', rarity: 'mythic', mcItem: 'totem_of_undying' },
      { name: 'Relicva Dragonului Boreal', rarity: 'glacial_relic', mcItem: 'dragon_breath' },
    ],
  },
];

export interface BossBestiaryDef {
  id: string;
  name: string;
  title: string;
  location: string;
  recommendedLevel: number;
  rarity: RarityId;
  lore: string;
  weaknesses: string[];
  phases: string[];
  drops: Array<{ name: string; rarity: RarityId }>;
}

export const BOSS_BESTIARY: readonly BossBestiaryDef[] = [
  {
    id: 'yeti-de-cristal',
    name: 'Yetiul de Cristal',
    title: 'Păzitorul Cavernei Înghețate',
    location: 'Caverna Înghețată',
    recommendedLevel: 1,
    rarity: 'rare',
    lore: 'O creatură străveche fuzionată cu cristalele din adâncul ghețarului.',
    weaknesses: ['Daune de foc', 'Atacuri la distanță'],
    phases: ['Faza 1: Lovituri de gheață', 'Faza 2: Furie cristalină sub 40% viață'],
    drops: [
      { name: 'Colț de Yeti Înghețat', rarity: 'rare' },
      { name: 'Cască din Gheață Runică', rarity: 'rare' },
    ],
  },
  {
    id: 'cavalerul-de-cenusa',
    name: 'Cavalerul de Cenușă',
    title: 'Comandantul Criptei de Obsidian',
    location: 'Cripta de Obsidian',
    recommendedLevel: 5,
    rarity: 'epic',
    lore: 'Fost gardian al regatului nordic, consumat de flăcările vulcanice.',
    weaknesses: ['Magie de gheață', 'Întreruperi de scut'],
    phases: ['Faza 1: Duel cu sabia', 'Faza 2: Invocarea gărzilor de cenușă'],
    drops: [
      { name: 'Platoșă de Obsidian Runic', rarity: 'epic' },
      { name: 'Nucleu Vulcanic', rarity: 'legendary' },
    ],
  },
  {
    id: 'arhontele-boreal',
    name: 'Arhontele Boreal',
    title: 'Suveranul Citadelei Glaciale',
    location: 'Citadela Glacială',
    recommendedLevel: 10,
    rarity: 'legendary',
    lore: 'Stăpânul furtunilor polare, capabil să înghețe întregi legiuni.',
    weaknesses: ['Distrugerea cristalelor de regenerare', 'Daune critice'],
    phases: ['Faza 1: Sulițe arctice', 'Faza 2: Viscol absolut'],
    drops: [
      { name: 'Coroana Arhontelui', rarity: 'legendary' },
      { name: 'Inima Ghețarului', rarity: 'mythic' },
    ],
  },
  {
    id: 'dragonul-de-bazalt',
    name: 'Dragonul de Bazalt',
    title: 'Calamitatea Tronului de Jar',
    location: 'Tronul de Jar',
    recommendedLevel: 15,
    rarity: 'glacial_relic',
    lore: 'Cel mai temut gardian al continentului, trezit din somnul milenar.',
    weaknesses: ['Atacuri coordonate pe aripi', 'Rezistență la foc'],
    phases: ['Faza 1: Zbor și meteoriți', 'Faza 2: Suflu de bazalt', 'Faza 3: Colaps vulcanic'],
    drops: [
      { name: 'Totemul Phoenixului', rarity: 'mythic' },
      { name: 'Relicva Dragonului Boreal', rarity: 'glacial_relic' },
    ],
  },
];

export type QuestCategory = 'main' | 'daily' | 'weekly' | 'profession' | 'guild' | 'seasonal';

export interface QuestDef {
  id: string;
  title: string;
  category: QuestCategory;
  categoryLabel: string;
  description: string;
  objective: string;
  recommendedLevel: number;
  rewardSummary: string;
}

export const QUEST_CATALOG: readonly QuestDef[] = [
  {
    id: 'main-trezirea-nordului',
    title: 'Trezirea Nordului',
    category: 'main',
    categoryLabel: 'Principală',
    description: 'Conectează-ți contul de Minecraft și vorbește cu Ghidul din Sanctuarul de Gheață.',
    objective: 'Finalizează asocierea contului și explorează zona centrală.',
    recommendedLevel: 1,
    rewardSummary: '150 XP & Titlu de Inițiat',
  },
  {
    id: 'daily-patrula-ghetarului',
    title: 'Patrula Ghețarului',
    category: 'daily',
    categoryLabel: 'Zilnică',
    description: 'Curăță monștrii care amenință drumurile din jurul taberei arctice.',
    objective: 'Elimină 15 creaturi ostile în biomurile de zăpadă.',
    recommendedLevel: 1,
    rewardSummary: '120 Galbeni & 100 XP (acordate în joc)',
  },
  {
    id: 'weekly-expeditie-temnita',
    title: 'Expediția Săptămânală',
    category: 'weekly',
    categoryLabel: 'Săptămânală',
    description: 'Adună un grup și finalizează o temniță de dificultate normală sau mai mare.',
    objective: 'Finalizează 3 temnițe în această săptămână.',
    recommendedLevel: 5,
    rewardSummary: '600 Galbeni & Cufăr Epic (acordate în joc)',
  },
  {
    id: 'prof-comanda-atelierului',
    title: 'Comanda Atelierului',
    category: 'profession',
    categoryLabel: 'Profesie',
    description: 'Livrează materiale rafinate pentru una dintre profesiile tale active.',
    objective: 'Produce 5 obiecte specifice profesiei tale.',
    recommendedLevel: 3,
    rewardSummary: '+250 XP Profesie',
  },
  {
    id: 'guild-stindardul-breslei',
    title: 'Stindardul Breslei',
    category: 'guild',
    categoryLabel: 'Breaslă',
    description: 'Contribuie împreună cu membrii breslei la progresul săptămânal.',
    objective: 'Acumulează 1.000 puncte de contribuție de breaslă.',
    recommendedLevel: 4,
    rewardSummary: '+500 XP Breaslă',
  },
  {
    id: 'seasonal-ecoul-iernii',
    title: 'Ecoul Iernii',
    category: 'seasonal',
    categoryLabel: 'De sezon',
    description: 'Participă la evenimentele mondiale ale sezonului activ.',
    objective: 'Finalizează 2 evenimente mondiale.',
    recommendedLevel: 5,
    rewardSummary: 'Insignă de Sezon & Puncte de Sezon',
  },
];

export interface AchievementDef {
  id: string;
  title: string;
  category: string;
  description: string;
  rarity: RarityId;
  points: number;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDef[] = [
  {
    id: 'primul-pas-in-nord',
    title: 'Primul Pas în Nord',
    category: 'Progres',
    description: 'Asociază contul web cu contul tău de Minecraft.',
    rarity: 'common',
    points: 10,
  },
  {
    id: 'stapanul-cavernei',
    title: 'Stăpânul Cavernei',
    category: 'Temnițe',
    description: 'Învinge Yetiul de Cristal în Caverna Înghețată.',
    rarity: 'rare',
    points: 25,
  },
  {
    id: 'maestru-artizan',
    title: 'Maestru Artizan',
    category: 'Profesii',
    description: 'Atinge nivelul 10 într-o profesie activă.',
    rarity: 'epic',
    points: 40,
  },
  {
    id: 'legenda-glaciara',
    title: 'Legendă Glaciară',
    category: 'Boși',
    description: 'Învinge Dragonul de Bazalt în Tronul de Jar.',
    rarity: 'glacial_relic',
    points: 100,
  },
];

export interface CosmeticDef {
  id: string;
  name: string;
  slot: 'titlu' | 'particule' | 'mantie' | 'rama_profil' | 'efect_eliminare';
  slotLabel: string;
  rarity: RarityId;
  decorativeOnly: true;
  p2w: false;
  obtainMethod: string;
  description: string;
}

export const COSMETIC_CATALOG: readonly CosmeticDef[] = [
  {
    id: 'titlu-explorator-boreal',
    name: 'Titlu: Explorator Boreal',
    slot: 'titlu',
    slotLabel: 'Titlu',
    rarity: 'uncommon',
    decorativeOnly: true,
    p2w: false,
    obtainMethod: 'Realizări de explorare',
    description: 'Afișează titlul decorativ „Explorator Boreal” lângă nume.',
  },
  {
    id: 'particule-fulgi-cristal',
    name: 'Aură Fulgi de Cristal',
    slot: 'particule',
    slotLabel: 'Particule',
    rarity: 'rare',
    decorativeOnly: true,
    p2w: false,
    obtainMethod: 'Progres de sezon',
    description: 'Efect vizual decorativ cu fulgi fini în jurul personajului (fără avantaje de luptă).',
  },
  {
    id: 'mantie-aurora-nordica',
    name: 'Mantia Aurorei Nordice',
    slot: 'mantie',
    slotLabel: 'Mantie',
    rarity: 'epic',
    decorativeOnly: true,
    p2w: false,
    obtainMethod: 'Evenimente mondiale',
    description: 'Mantie cosmetică inspirată de aurora boreală.',
  },
  {
    id: 'rama-relicva-glaciara',
    name: 'Ramă Profil: Relicvă Glaciară',
    slot: 'rama_profil',
    slotLabel: 'Ramă de profil',
    rarity: 'glacial_relic',
    decorativeOnly: true,
    p2w: false,
    obtainMethod: 'Finalizarea sezonului la rang înalt',
    description: 'Ramă decorativă exclusiv vizuală pentru profilul web.',
  },
];

export interface WorldEventTemplateDef {
  id: string;
  name: string;
  type: string;
  description: string;
  cadence: string;
}

export const WORLD_EVENT_TEMPLATES: readonly WorldEventTemplateDef[] = [
  {
    id: 'furtuna-cristalelor',
    name: 'Furtuna Cristalelor',
    type: 'minerit',
    description: 'Noduri temporare de cristal apar în zonele arctice.',
    cadence: 'Planificat de serverul Minecraft',
  },
  {
    id: 'invazia-ghetarului',
    name: 'Invazia Ghețarului',
    type: 'boss_mondial',
    description: 'Un boss mondial apare și poate fi înfruntat cooperativ de toți jucătorii.',
    cadence: 'Planificat de serverul Minecraft',
  },
  {
    id: 'targul-nordic',
    name: 'Târgul Nordic',
    type: 'economie',
    description: 'Negustori itineranți aduc rețete și cosmetice decorative de sezon.',
    cadence: 'Weekenduri speciale',
  },
];

export const CONTENT_DOMAINS = [
  'items',
  'classes',
  'professions',
  'quests',
  'dungeons',
  'bosses',
  'shops',
  'events',
  'seasons',
  'cosmetics',
] as const;

export type ContentDomain = (typeof CONTENT_DOMAINS)[number];

const RPG_CLASS_MAP = new Map<RpgClassId, RpgClassDef>(RPG_CLASSES.map((cls) => [cls.id, cls]));
const RPG_ABILITY_MAP = new Map<string, { classDef: RpgClassDef; ability: RpgAbilityDef }>();
for (const cls of RPG_CLASSES) {
  for (const ability of cls.abilities) {
    RPG_ABILITY_MAP.set(ability.id, { classDef: cls, ability });
  }
}
const RPG_DUNGEON_MAP = new Map<string, RpgDungeonDef>(
  RPG_DUNGEONS.map((dungeon) => [dungeon.id, dungeon]),
);

export function getRpgClassById(classId: RpgClassId): RpgClassDef {
  return RPG_CLASS_MAP.get(classId) ?? RPG_CLASSES[0]!;
}

export function getRpgAbilityById(
  abilityId: string,
): { classDef: RpgClassDef; ability: RpgAbilityDef } | null {
  return RPG_ABILITY_MAP.get(abilityId) ?? null;
}

export function getRpgDungeonById(dungeonId: string): RpgDungeonDef | null {
  return RPG_DUNGEON_MAP.get(dungeonId) ?? null;
}

export function isValidRpgClassId(value: string): value is RpgClassId {
  return RPG_CLASS_MAP.has(value as RpgClassId);
}
