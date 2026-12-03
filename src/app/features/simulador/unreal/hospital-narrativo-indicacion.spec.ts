import { TestBed } from '@angular/core/testing';
import { LibretaStore } from '../investigacion/libreta.store';
import { AdaptadorPistasNarrativas } from '../services/adaptador-pistas-narrativas';
import { CoordinadorNarrativoInteriores } from '../services/coordinador-narrativo-interiores';
import type { GuionNarrativo } from '../narrativa/narrativa.models';
import { HospitalNarrativoUnreal } from './hospital-narrativo-unreal';
import { HospitalUnreal } from './hospital-unreal';
import { INTERIORES_NARRATIVOS_UNREAL } from './interiores-narrativos-unreal';

/** DC-SIM-UX-03-R1: la indicación del interior no cita personajes de la demostración en un caso aplicado. */
describe('HospitalNarrativoUnreal · indicación del interior', () => {
  function crear() {
    TestBed.configureTestingModule({
      imports: [HospitalNarrativoUnreal],
      providers: [LibretaStore, AdaptadorPistasNarrativas, CoordinadorNarrativoInteriores, HospitalUnreal],
    });
    const f = TestBed.createComponent(HospitalNarrativoUnreal);
    return { f, hospital: TestBed.inject(HospitalUnreal) };
  }
  const hospitalInterior = INTERIORES_NARRATIVOS_UNREAL.find((i) => i.edificioId === 'hospital-prueba')!;

  it('demostración: conserva la indicación de la ficha', () => {
    const { f, hospital } = crear();
    hospital.edificioActivo.set(hospitalInterior);
    expect(f.componentInstance.indicacion()).toBe(hospitalInterior.indicaciones);
  });

  it('caso aplicado: nombra solo a las personas del caso y conserva cómo salir', () => {
    const { f, hospital } = crear();
    const guion = { personajes: [{ id: 'medica', nombre: 'Dra. Lucía Campos' }] } as unknown as GuionNarrativo;
    hospital.usarGuionesDelCaso(new Map([['hosp-npc-doctor', guion]]));
    hospital.edificioActivo.set(hospitalInterior);
    const texto = f.componentInstance.indicacion();
    expect(texto).toContain('Acércate a Dra. Lucía Campos y pulsa E para conversar.');
    expect(texto).not.toMatch(/paciente/i);
    expect(texto).toContain('Para salir, camina hasta las puertas de vidrio.');
  });
});
