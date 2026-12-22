// Modul mit top-level await: main.ts läuft erst weiter, wenn die Fahrzeugmodelle da sind.
import { loadCars } from './carData';

await loadCars();
