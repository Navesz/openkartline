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
  'results.drivenSlower': {
    en: '{gap} s slower than the estimate',
    'pt-BR': '{gap} s mais lenta que a estimativa',
  },
  'results.drivenFaster': {
    en: '{gap} s faster than the estimate',
    'pt-BR': '{gap} s mais rápida que a estimativa',
  },
  'results.drivenSame': { en: 'the same as the estimate', 'pt-BR': 'igual à estimativa' },
  'results.drivenNote': {
    en: 'Timed by the clock in your GPS file, to about a tenth or two. The estimate takes the path you drove as the middle of the track.',
    'pt-BR':
      'Medida pelo relógio do seu arquivo de GPS, com precisão de um ou dois décimos. A estimativa usa o caminho que você fez como o meio da pista.',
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
  'results.tableNote': {
    en: 'Distances count from the start line, along the racing line.',
    'pt-BR': 'As distâncias contam da linha de largada, ao longo da trajetória.',
  },
  // A mapped outline begins wherever whoever drew it began.
  'results.tableNoteMapped': {
    en: 'Distances count along the racing line, from the start marked on this map. That is not the start line painted on the track.',
    'pt-BR':
      'As distâncias contam ao longo da trajetória, a partir da largada marcada neste mapa. Ela não é a linha de largada pintada na pista.',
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
