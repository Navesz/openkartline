import { defineMessages } from '../locales'

export const results = defineMessages({
  'results.ariaEmpty': { en: 'Results', 'pt-BR': 'Resultados' },
  'results.ariaLabel': { en: 'Lap results', 'pt-BR': 'Resultados da volta' },
  'results.emptyTitle': { en: 'No lap yet', 'pt-BR': 'Nenhuma volta ainda' },
  'results.emptyBody': {
    en: 'The lap time and the braking points appear here as soon as the track can be solved.',
    'pt-BR': 'O tempo de volta e os pontos de frenagem aparecem aqui assim que a pista puder ser calculada.',
  },

  'results.estimatedLap': { en: 'Estimated lap', 'pt-BR': 'Volta estimada' },
  'results.previousLap': { en: 'Previous lap', 'pt-BR': 'Volta anterior' },
  // Beside the lap time, always: the time belongs to this line, and this line
  // is not the fastest one.
  'results.smoothBaseline': { en: 'smooth baseline', 'pt-BR': 'linha-base suave' },
  'results.baselineNote': {
    en: 'The smoothest line the solver found, not the fastest.',
    'pt-BR': 'A linha mais suave que o solver achou, não a mais rápida.',
  },
  'results.kartLine': {
    en: '{power} hp, {mass} kg with driver, grip {grip}',
    'pt-BR': '{power} hp, {mass} kg com piloto, aderência {grip}',
  },
  'results.changeKart': { en: 'Change', 'pt-BR': 'Trocar' },
  'results.drivenBest': { en: 'Your best of {laps} laps', 'pt-BR': 'Sua melhor de {laps} voltas' },
  'results.drivenLap': { en: 'Your lap', 'pt-BR': 'Sua volta' },
  // No difference in seconds beside it: most of that would be how the import
  // works. `sessionLaps.test.ts` holds the figure to what it measures.
  'results.drivenNote': {
    en: 'By the clock in your GPS file. The estimate is not a target for it: it takes the path you drove as the middle of the track, which opens up the corners. In simulated sessions that alone made it up to 7 s quicker than the driver.',
    'pt-BR':
      'Pelo relógio do seu arquivo de GPS. A estimativa não é uma meta para ela: usa o caminho que você fez como o meio da pista, o que abre as curvas. Em sessões simuladas, só isso já a deixou até 7 s mais rápida que o piloto.',
  },
  'results.trackLength': { en: 'Length', 'pt-BR': 'Extensão' },
  'results.maxSpeed': { en: 'Fastest', 'pt-BR': 'Máxima' },
  'results.minSpeed': { en: 'Slowest', 'pt-BR': 'Mínima' },

  'results.whereToBrake': { en: 'Where to brake', 'pt-BR': 'Onde frear' },
  'results.columnCorner': { en: 'Corner', 'pt-BR': 'Curva' },
  'results.columnBrake': { en: 'Brake at', 'pt-BR': 'Freie em' },
  'results.columnApex': { en: 'Slowest', 'pt-BR': 'Mínima' },
  'results.columnThrottle': { en: 'Throttle at', 'pt-BR': 'Acelere em' },
  'results.columnNotes': { en: 'My notes', 'pt-BR': 'Minhas anotações' },
  'results.liftOnly': { en: 'lift off', 'pt-BR': 'só alivie' },
  'results.showCorner': {
    en: 'Show corner {number} on the map',
    'pt-BR': 'Mostrar a curva {number} no mapa',
  },
  'results.noCorners': {
    en: 'This kart takes the whole lap flat out.',
    'pt-BR': 'Este kart faz a volta inteira de pé embaixo.',
  },
  // The same for every track, because none of them says where that line is: a
  // mapped outline begins where somebody began to draw it, a GPS session is cut
  // on whichever straight suits, and neither a file nor a link keeps which it was.
  'results.tableNote': {
    en: 'Distances count along the racing line, from the start marked on the map. The start line painted on the track may be somewhere else.',
    'pt-BR':
      'As distâncias contam ao longo da trajetória, a partir da largada marcada no mapa. A linha de largada pintada na pista pode estar em outro lugar.',
  },

  'results.copy': { en: 'Copy', 'pt-BR': 'Copiar' },
  'results.copied': { en: 'Copied', 'pt-BR': 'Copiado' },
  'results.print': { en: 'Print', 'pt-BR': 'Imprimir' },
  'results.copyDone': { en: 'Braking points copied.', 'pt-BR': 'Pontos de frenagem copiados.' },
  'results.copyFailed': {
    en: 'Your browser did not allow the copy. Nothing was copied: select the text below and copy it yourself.',
    'pt-BR':
      'Seu navegador não permitiu a cópia. Nada foi copiado: selecione o texto abaixo e copie você mesmo.',
  },
  'results.copyTextAria': { en: 'Braking points as text', 'pt-BR': 'Pontos de frenagem em texto' },
  'results.copyLap': {
    en: 'Estimated lap {time} (smooth baseline)',
    'pt-BR': 'Volta estimada {time} (linha-base suave)',
  },
  'results.copyStats': {
    en: 'Length {length} m, fastest {top} km/h, slowest {slowest} km/h',
    'pt-BR': 'Extensão {length} m, máxima {top} km/h, mínima {slowest} km/h',
  },
  'results.copyBrake': { en: 'brake at {distance} m', 'pt-BR': 'freie em {distance} m' },
  'results.copyLift': { en: 'lift off', 'pt-BR': 'só alivie' },
  'results.copyApex': { en: 'slowest {speed} km/h', 'pt-BR': 'mínima {speed} km/h' },
  'results.copyThrottle': { en: 'throttle at {distance} m', 'pt-BR': 'acelere em {distance} m' },
  'results.copyWarning': {
    en: 'An estimate, not checked against real laps. Made with {url}',
    'pt-BR': 'Uma estimativa, não conferida com voltas reais. Feito em {url}',
  },

  'results.howSolved': { en: 'How this lap was solved', 'pt-BR': 'Como esta volta foi calculada' },
  'results.stationsNote': {
    en: 'Solved at {count} points around the lap, {spacing} m apart.',
    'pt-BR': 'Calculada em {count} pontos ao longo da volta, a cada {spacing} m.',
  },
  'results.edgeGapNote': {
    en: 'At its closest, the side of the kart is {gap} cm from the edge.',
    'pt-BR': 'No ponto mais próximo, a lateral do kart fica a {gap} cm da borda.',
  },
  'results.widthNote': {
    en: 'The map does not say how wide the track is, so {width} m is an estimate. The distance to the edge and the lap time depend on it.',
    'pt-BR':
      'O mapa não diz qual é a largura da pista, então {width} m é uma estimativa. A distância até a borda e o tempo de volta dependem dela.',
  },
  'results.solverLabel': { en: 'Solver: {solver}', 'pt-BR': 'Solver: {solver}' },

  'results.distanceAfterStart': {
    en: '{distance} m after the start',
    'pt-BR': '{distance} m após a largada',
  },
  'results.telemetryAria': { en: 'Speed and pedals', 'pt-BR': 'Velocidade e pedais' },
  'results.speedAndInputs': { en: 'Speed and pedals', 'pt-BR': 'Velocidade e pedais' },
  'results.chartAria': {
    en: 'Speed, throttle and brake around the lap, with the braking zones numbered',
    'pt-BR': 'Velocidade, acelerador e freio ao longo da volta, com as zonas de frenagem numeradas',
  },
  'results.legendThrottle': { en: 'Throttle', 'pt-BR': 'Acelerador' },
  'results.legendBrake': { en: 'Brake', 'pt-BR': 'Freio' },
  'results.legendHelp': {
    en: 'Point at the chart to find the place on the map',
    'pt-BR': 'Aponte no gráfico para achar o lugar no mapa',
  },
})
