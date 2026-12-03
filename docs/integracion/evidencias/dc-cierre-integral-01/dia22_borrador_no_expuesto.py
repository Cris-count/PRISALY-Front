"""DC-CIERRE-INTEGRAL-01-R2 · DIA-22/DIA-23 contra el QA narrativo aislado (http://localhost:18375), endpoints oficiales.
Publica v1, guarda un borrador v2 distinto SIN publicar, programa, convoca a estudiante.demo, abre e inicia el intento.
Comprueba: el docente ve borrador v2 + publicado v1; el estudiante recibe por P1 solo v1 (hash y texto), nunca v2.
Uso: python dia22_borrador_no_expuesto.py <salida.json>"""
import datetime, http.cookiejar, json, sys, time, urllib.error, urllib.request, uuid

B = 'http://localhost:18375/api'; O = 'http://localhost:18375'; EST = 'c29b20ef-49f8-4777-b499-6f6fa30f156a'
pasos = []


def call(m, p, tok=None, d=None, etag=None, crudo=None, opener=None):
    h = {'Origin': O}
    if tok: h['Authorization'] = 'Bearer ' + tok
    if etag: h['If-Match'] = etag
    body = None
    if crudo is not None: h['Content-Type'] = 'application/json'; body = crudo.encode()
    elif d is not None: h['Content-Type'] = 'application/json'; body = json.dumps(d).encode()
    req = urllib.request.Request(B + p, body, h, method=m)
    try: r = (opener.open if opener else urllib.request.urlopen)(req)
    except urllib.error.HTTPError as e: r = e
    raw = r.read(); j = json.loads(raw) if raw and raw[:1] in b'{[' else None
    pasos.append({'metodo': m, 'ruta': p.split('?')[0], 'estado': r.status if hasattr(r, 'status') else r.code})
    return j, r.headers.get('ETag'), (r.status if hasattr(r, 'status') else r.code)


def guion(texto):
    return {'formato': 'prisaly-guion-1', 'inicio': 'hospital',
            'espacios': [{'idEspacio': 'hospital', 'titulo': 'Hospital', 'recursoVisual': 'edificio:hospital'}],
            'personajes': [{'idPersonaje': 'dra-dia22', 'nombre': 'Dra. DIA-22', 'rol': 'Médica', 'recursoVisual': 'npc:hosp-npc-doctor'}],
            'intervenciones': [{'idIntervencion': 'i', 'idEspacio': 'hospital', 'idPersonaje': 'dra-dia22',
                                'dialogos': [{'idPersonaje': 'dra-dia22', 'texto': texto}]}]}


dt = call('POST', '/v1/qa/acceso-rapido/personal/docente')[0]['accessToken']
caso, esc, preg, opc = (str(uuid.uuid4()) for _ in range(4))
call('POST', '/v1/casos', dt, {'idCaso': caso, 'titulo': 'DIA-22 borrador no expuesto', 'tiempoEstimadoSegundos': 600})


def w(m, suf, d):
    tag = call('GET', '/v1/casos/' + caso, dt)[1]
    return call(m, '/v1/casos/' + caso + suf, dt, d, etag=tag)


w('POST', '/escenarios', {'idEscenario': esc, 'orden': 1})
w('POST', f'/escenarios/{esc}/preguntas', {'idPregunta': preg, 'enunciado': 'Pregunta DIA-22', 'orden': 1})
w('POST', f'/preguntas/{preg}/opciones', {'idOpcion': opc, 'texto': 'Correcta', 'esCorrecta': True, 'explicacion': 'QA', 'orden': 1})
w('PUT', '/rubrica', {'nombre': 'Rúbrica DIA-22', 'criterios': [{'id': 'c', 'descripcion': 'C', 'puntaje': 1}],
                      'preguntas': [{'idPregunta': preg, 'valorPregunta': 5.00, 'criterio': 'c'}]})
w('POST', '/publicar', None)
call('PUT', f'/v1/casos/{caso}/narrativa', dt, crudo=json.dumps(guion('TEXTO PUBLICADO v1'), ensure_ascii=False))
v1 = call('POST', f'/v1/casos/{caso}/narrativa/publicar', dt)[0]
v2 = call('PUT', f'/v1/casos/{caso}/narrativa', dt, crudo=json.dumps(guion('BORRADOR v2 NO PUBLICADO'), ensure_ascii=False))[0]
vista = call('GET', f'/v1/casos/{caso}/narrativa', dt)[0]
ahora = datetime.datetime.now(datetime.timezone.utc)
s = call('POST', '/m4/sesiones', dt, {'casoId': caso, 'titulo': 'DIA-22', 'mensajePersonalizado': 'DIA-22',
    'fechaInicio': (ahora + datetime.timedelta(seconds=40)).isoformat(), 'fechaFin': (ahora + datetime.timedelta(hours=2)).isoformat(),
    'tiempoMaximoParticipacionSegundos': 3600, 'lugarFisico': 'QA'})[0]
sid = s.get('idSesion', s.get('id'))
call('POST', f'/m4/sesiones/{sid}/convocatorias', dt, {'estudianteId': EST})
time.sleep(45)
call('PATCH', f'/m4/sesiones/{sid}/estado', dt, {'nuevoEstado': 'EnCurso'})
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
call('POST', '/v1/qa/acceso-rapido/estudiante', opener=op)
it = call('POST', f'/v1/estudiantes/sesiones/{sid}/intentos', opener=op)[0]['intento']['idIntento']
p1 = call('GET', f'/v1/estudiantes/intentos/{it}/narrativa', opener=op)[0]
texto_p1 = json.dumps(p1['definicion'], ensure_ascii=False)
resultado = {
    'fecha': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'caso': caso, 'sesion': sid, 'intento': it,
    'publicado_v1': {'idGuion': v1['idGuion'], 'version': v1['version'], 'hash': v1['hashDefinicion']},
    'borrador_v2': {'idGuion': v2['idGuion'], 'version': v2['version'], 'estado': v2['estado'], 'hash': v2['hashDefinicion']},
    'docente_ve': {'borrador': vista['borrador'] and vista['borrador']['version'], 'publicado': vista['publicado'] and vista['publicado']['version']},
    'p1_estudiante': {'idGuion': p1['idGuion'], 'version': p1['version'], 'hash': p1['hashDefinicion']},
    'DIA22_borrador_no_expuesto': p1['idGuion'] != v2['idGuion'] and 'BORRADOR v2' not in texto_p1,
    'DIA23_version_autorizada': p1['idGuion'] == v1['idGuion'] and p1['hashDefinicion'] == v1['hashDefinicion'] and 'TEXTO PUBLICADO v1' in texto_p1,
    'pasos_http': pasos}
open(sys.argv[1], 'w', encoding='utf8').write(json.dumps(resultado, ensure_ascii=False, indent=1))
print(json.dumps({k: v for k, v in resultado.items() if k != 'pasos_http'}, ensure_ascii=False, indent=1))
