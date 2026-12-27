'use client';
import {
  Anchor, Armchair, Award, Banknote, Bean, Bike, BookOpen, Bird, Bus, CalendarDays, Check, CircleHelp, Cloud, CloudLightning, CloudRain, CloudSun, Compass, Construction, Crown, Dices, Diamond, Droplet, Droplets,
  Drum, Factory, FileCheck, Fish, Flag, FlaskConical, Flame, Flower2, Footprints, Fuel, Gem, Gift, GraduationCap, HandHeart, HandHelping, Handshake, Hammer, HardHat, Heart, Home, Hotel, House, Key, Landmark, Leaf, Lightbulb, Lock, LockOpen, MapPin,
  Medal, Microscope, Milk, Moon, Mountain, Music, Package, Palette, PawPrint, Pickaxe, Rainbow, Recycle, Route, Save, Scale, School, Search, Settings, ShieldAlert, Ship, Shell, ShoppingBasket, Smartphone, Snowflake, Sparkles, Sprout, Star, Stethoscope, Sun, Target, Tent,
  Theater, TrafficCone, TreePalm, TreePine, Tractor, TrendingDown, TrendingUp, TriangleAlert, Trophy, Truck, User, Users, Utensils, Warehouse, Wheat, Wrench, Zap, Bell, Scroll, Earth, Axe, Egg, Hexagon, Lamp, CarTaxiFront, Building2, Radio, Shirt, Coffee, Soup, type LucideIcon,
} from 'lucide-react';

/** Game data names its icons with one character; the interface draws them all from one line-icon set. */
const ICONS: Record<string, LucideIcon> = {
  '☕': Coffee, '🍴': Soup,
  '📉': TrendingDown, '📈': TrendingUp, '⛽': Fuel, '👷': HardHat, '⚡': Zap, '💧': Droplet, '🎓': GraduationCap, '🌱': Sprout, '🍂': Leaf, '🌾': Wheat, '🔍': Search, '🔎': Search, '🧪': FlaskConical, '🪴': Sprout, '🚜': Tractor, '📦': Package, '⚠': TriangleAlert, '🚫': ShieldAlert,
  '🏆': Trophy, '🌟': Sparkles, '✨': Sparkles, '🔓': LockOpen, '🔒': Lock, '🚶': Footprints, '📍': MapPin, '🌍': Earth, '🏡': House, '🏠': Home, '🚌': Bus, '🏁': Flag, '🏗': Construction, '🚛': Truck, '🚚': Truck, '🚢': Ship, '⛴': Ship, '🎨': Palette, '📱': Smartphone, '🎮': Compass, '🌙': Moon,
  '🏭': Factory, '💰': Banknote, '🧭': Compass, '💾': Save, '🦠': ShieldAlert, '⭐': Star, '★': Star, '🧺': ShoppingBasket, '🌿': Leaf, '👤': User, '🎲': Dices, '📖': BookOpen, '🟤': Droplets, '⚖': Scale, '✅': Check, '✓': Check, '🛠': Wrench, '⏳': CalendarDays, '💡': Lightbulb, '🚿': Droplets, '♥': Heart, '💛': HandHeart, '🎁': Gift,
  '⚙': Settings, '👥': Users, '📊': TrendingUp, '📅': CalendarDays, '🛣': Route, '🤝': Handshake, '🎯': Target, '⛺': Tent, '✈': Ship, '🫚': Sprout, '🫘': Bean, '🥄': Hexagon, '🧴': FlaskConical, '🛢': Milk, '🔥': Flame, '☀': Sun, '⛅': CloudSun, '🌧': CloudRain, '⛈': CloudLightning, '☁': Cloud, '👑': Crown, '🦅': Bird, '💎': Diamond,
  '🏦': Landmark, '🏍': Bike, '🌺': Flower2, '⛲': Droplets, '🐔': Egg, '🐝': Hexagon, '🐐': PawPrint, '🐟': Fish, '🐄': Milk, '🛖': Armchair, '🍲': Utensils, '🏨': Hotel, '🚰': Droplet, '🏫': School, '🏥': Stethoscope, '🏺': Scroll, '🌈': Rainbow, '🐆': PawPrint, '⚓': Anchor, '🐚': Shell, '⛏': Pickaxe, '🪘': Drum, '🧵': Recycle, '🐦': Bird, '🎭': Theater,
  '🪓': Axe, '🏮': Lamp, '🗿': Mountain, '📯': Music, '🔔': Bell, '🏛': Landmark, '🔬': Microscope, '🌦': CloudSun, '🤲': HandHelping, '🔧': Wrench, '💪': Hammer, '🧑': User, '🎉': Award, '🏅': Medal, '📜': FileCheck, '🔑': Key, '❄': Snowflake, '🚧': TrafficCone, '🌴': TreePalm, '🏚': Warehouse, '💠': Gem, '🛺': CarTaxiFront, '🏢': Building2, '👗': Shirt, '🎙': Radio, '🍠': Drum, '🎄': TreePine,
};
const FIRST = /^\p{Extended_Pictographic}|^[★✓♥]/u;
/** A country flag is drawn as its two letters: flags don't exist in every system's font. */
const country = (e: string) => { const c = [...e].map(ch => ch.codePointAt(0)! - 0x1f1e6); return c.length === 2 && c.every(n => n >= 0 && n < 26) ? String.fromCharCode(65 + c[0], 65 + c[1]) : null; };

export function Glyph({ e, size = 16, tile, className = '' }: { e: string; size?: number; tile?: boolean; className?: string }) {
  const code = country(e);
  if (code) return <span className="country" aria-hidden>{code}</span>;
  const Icon = ICONS[e.match(FIRST)?.[0] ?? e] ?? CircleHelp;
  const icon = <Icon size={size} strokeWidth={1.9} aria-hidden className={tile ? undefined : `glyph ${className}`} />;
  return tile ? <span className={`glyph-tile ${className}`} aria-hidden>{icon}</span> : icon;
}

/** Messages from the game may carry a decorative symbol. The interface says them in words. */
export const plain = (text: string) => text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+\s?/gu, '').trim();

/** The picture of someone on the farm, by name or by their id. */
export function Face({ name, size = 48 }: { name: string; size?: number }) {
  const file = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="face" src={`/people/${file}.webp`} alt="" width={size} height={size} loading="lazy" onError={e => { e.currentTarget.src = '/people/tunde.webp'; e.currentTarget.onerror = null; }} />;
}
