import { defineMessages } from '../locales'

export const panel = defineMessages({
  'panel.ariaConfig': { en: 'Simulation configuration', 'pt-BR': 'Configuração da simulação' },
  'panel.trackHeading': { en: 'Track', 'pt-BR': 'Pista' },
  // What the form is for, on a phone, where it is closed until it is asked for.
  'panel.trackForm': { en: 'Import or edit a track', 'pt-BR': 'Importar ou editar uma pista' },
  'panel.projectFile': { en: 'Project file', 'pt-BR': 'Arquivo do projeto' },
  'panel.startFromExample': { en: 'Circuit', 'pt-BR': 'Circuito' },
  'panel.syntheticGroup': { en: 'Made up, for testing', 'pt-BR': 'Inventadas, para testar' },
  'panel.trackAurora': { en: 'Aurora Circuit', 'pt-BR': 'Circuito Aurora' },
  'panel.trackOval': { en: 'Validation Oval', 'pt-BR': 'Oval de validação' },
  'panel.trackHairpin': { en: 'Hairpin Complex', 'pt-BR': 'Complexo Hairpin' },
  'panel.trackAttribution': {
    en: 'Shape: {attribution}. Traced from a map, not surveyed.',
    'pt-BR': 'Traçado: {attribution}. Tirado de um mapa, não medido no local.',
  },
  'panel.shortLayout': {
    en: 'This is the short layout. The map does not have the full circuit as one loop.',
    'pt-BR': 'Este é o traçado curto. O mapa não tem o circuito completo como uma volta só.',
  },
  'panel.widthEstimate': {
    en: 'The {width} m width is an estimate: set it if you know it.',
    'pt-BR': 'A largura de {width} m é uma estimativa: ajuste se você souber.',
  },
  // On the phone's map, after the credit, where there is room for two words.
  'panel.widthEstimateShort': { en: 'width estimated', 'pt-BR': 'largura estimada' },
  'panel.trackName': { en: 'Track name', 'pt-BR': 'Nome da pista' },
  'panel.width': { en: 'Width', 'pt-BR': 'Largura' },
  'panel.direction': { en: 'Direction', 'pt-BR': 'Sentido' },
  'panel.clockwise': { en: 'Clockwise', 'pt-BR': 'Horário' },
  'panel.counterclockwise': { en: 'Counterclockwise', 'pt-BR': 'Anti-horário' },
  'panel.pointsCount': { en: '{count} points', 'pt-BR': '{count} pontos' },
  'panel.noScaleWarning': {
    en: 'the image has no scale yet',
    'pt-BR': 'a imagem ainda não tem escala',
  },
  'panel.metersCoordinates': { en: 'coordinates in metres', 'pt-BR': 'coordenadas em metros' },
  'panel.traceFromReal': { en: 'Or bring your own', 'pt-BR': 'Ou traga a sua' },
  'panel.trackImageButton': { en: 'Photo or map', 'pt-BR': 'Foto ou mapa' },
  'panel.gpsButton': { en: 'GPS session', 'pt-BR': 'Sessão de GPS' },
  'panel.importTrackImageAria': { en: 'Import track image', 'pt-BR': 'Importar imagem da pista' },
  'panel.importGpsAria': { en: 'Import GPS track', 'pt-BR': 'Importar trajeto GPS' },
  'panel.imageDimensions': { en: 'Image {width}×{height} px', 'pt-BR': 'Imagem {width}×{height} px' },
  'panel.imageScale': { en: ' · scale {scale} m/px', 'pt-BR': ' · escala {scale} m/px' },
  'panel.imageNoScale': {
    en: ' · no scale (use the Calibrate tool on the map)',
    'pt-BR': ' · sem escala (use a ferramenta Calibrar no mapa)',
  },
  // Deliberately not the canvas overlay's 'Apply scale': two buttons sharing
  // an accessible name is ambiguous for anyone navigating by name, and it
  // breaks Playwright's strict-mode locators outright.
  'panel.trackCustom': { en: 'Custom track: {name}', 'pt-BR': 'Pista personalizada: {name}' },
  'panel.calibrationApply': { en: 'Set scale', 'pt-BR': 'Definir escala' },
  'panel.calibrationPixels': {
    en: 'Known distance on the image',
    'pt-BR': 'Distância conhecida na imagem',
  },
  'panel.calibrationMeters': {
    en: 'That distance in real metres',
    'pt-BR': 'Essa distância em metros reais',
  },
  'panel.removeButton': { en: 'remove', 'pt-BR': 'remover' },
  'panel.editPointSummary': { en: 'Name and coordinates', 'pt-BR': 'Nome e coordenadas' },
  'panel.previousPointAria': { en: 'Previous point', 'pt-BR': 'Ponto anterior' },
  'panel.pointLabel': { en: 'Point', 'pt-BR': 'Ponto' },
  'panel.pointOf': { en: '{index} of {total}', 'pt-BR': '{index} de {total}' },
  'panel.nextPointAria': { en: 'Next point', 'pt-BR': 'Próximo ponto' },
  'panel.pointCoordinate': { en: 'Point {index} · {axis}', 'pt-BR': 'Ponto {index} · {axis}' },
  'panel.removePoint': { en: 'Remove point {index}', 'pt-BR': 'Remover ponto {index}' },
  'panel.kartHeading': { en: 'Kart and driver', 'pt-BR': 'Kart e piloto' },
  'panel.category': { en: 'Class', 'pt-BR': 'Categoria' },
  'panel.custom': { en: 'Custom', 'pt-BR': 'Personalizado' },
  // The kart the app opens with is nobody's class, and nobody typed it either.
  'panel.exampleKart': { en: 'Example kart', 'pt-BR': 'Kart de exemplo' },
  'panel.exampleKartNote': {
    en: 'Not a real class. Pick yours, or type its figures below.',
    'pt-BR': 'Não é uma categoria real. Escolha a sua ou digite os números abaixo.',
  },
  'panel.presetNote': {
    en: 'Power and minimum weight are published figures. Grip and braking are estimates.',
    'pt-BR': 'Potência e peso mínimo são publicados. Aderência e frenagem são estimativas.',
  },
  'panel.power': { en: 'Power', 'pt-BR': 'Potência' },
  'panel.topSpeed': { en: 'Top speed', 'pt-BR': 'Vel. máxima' },
  'panel.kartMass': { en: 'Kart weight', 'pt-BR': 'Peso do kart' },
  'panel.driverMass': { en: 'Driver weight', 'pt-BR': 'Peso do piloto' },
  'panel.advancedSettings': { en: 'Grip, brakes and margin', 'pt-BR': 'Aderência, freio e margem' },
  'panel.grip': { en: 'Grip', 'pt-BR': 'Aderência' },
  'panel.gripHint': {
    en: '1.0 is about a dry rental tyre',
    'pt-BR': '1,0 é perto de um pneu de rental seco',
  },
  'panel.braking': { en: 'Braking', 'pt-BR': 'Frenagem' },
  'panel.margin': { en: 'Margin', 'pt-BR': 'Margem' },
  'panel.marginHint': { en: 'Between the kart and the edge', 'pt-BR': 'Entre o kart e a borda' },
  'panel.totalMass': { en: 'Kart and driver together', 'pt-BR': 'Kart e piloto juntos' },
})
