import { defineMessages } from '../locales'

export const imports = defineMessages({
  'imports.gpxNoPoints': {
    en: 'The GPX file has no track points (<trkpt>).',
    'pt-BR': 'O arquivo GPX não contém pontos de trajeto (<trkpt>).',
  },
  'imports.csvInvalidRow': {
    en: 'Line {line} of the CSV does not contain a numeric "lat,lon".',
    'pt-BR': 'Linha {line} do CSV não contém "lat,lon" numérico.',
  },
  'imports.tooManyPoints': {
    en: '{source} exceeds the limit of {limit} points.',
    'pt-BR': 'O {source} excede o limite de {limit} pontos.',
  },
  'imports.notEnoughPoints': {
    en: '{source} needs at least 8 valid track points.',
    'pt-BR': 'O {source} precisa de pelo menos 8 pontos de trajeto válidos.',
  },
  'imports.trackTooShort': {
    en: 'The track log is {length} m — too short for a circuit.',
    'pt-BR': 'O trajeto tem {length} m — curto demais para uma pista.',
  },
  'imports.trackTooLong': {
    en: 'The track log is {length} km long, and no repeated lap was found in it. If it holds several laps, cut one out and import that.',
    'pt-BR':
      'O trajeto tem {length} km e nenhuma volta repetida foi encontrada nele. Se ele tiver várias voltas, recorte uma e importe só ela.',
  },
  'imports.noFullLap': {
    en: 'There is no full lap in this file: it ends {gap} m from where it starts. Record from one crossing of the start line to the next, or longer.',
    'pt-BR':
      'Não há uma volta completa neste arquivo: ele termina a {gap} m de onde começa. Grave de uma passagem pela linha de largada até a seguinte, ou mais.',
  },
  'imports.noLoop': {
    en: 'There is no lap in this file: the trace never goes round a circuit. A drive along the pit lane looks like this.',
    'pt-BR':
      'Não há uma volta neste arquivo: o trajeto não contorna uma pista. Uma passagem pelos boxes fica assim.',
  },
  'imports.severalLaps': {
    en: 'This file seems to contain several laps, but they could not be told apart. Cut one lap out of it and import that.',
    'pt-BR':
      'Este arquivo parece conter várias voltas, mas não foi possível separá-las. Recorte uma volta e importe só ela.',
  },
  'imports.simplifiedTooFewPoints': {
    en: 'The simplified track log has fewer than 4 points; record a complete lap.',
    'pt-BR': 'O trajeto simplificado ficou com menos de 4 pontos; grave uma volta completa.',
  },

  'imports.gpsTooLarge': {
    en: 'The GPS trace exceeds the {limit} MB limit.',
    'pt-BR': 'O traçado GPS excede o limite de {limit} MB.',
  },
  'imports.imageTooLarge': {
    en: 'The image exceeds the {limit} MB limit.',
    'pt-BR': 'A imagem excede o limite de {limit} MB.',
  },
  'imports.imageWrongFormat': {
    en: 'Use a PNG or JPEG image of the circuit.',
    'pt-BR': 'Use uma imagem PNG ou JPEG da pista.',
  },
  'imports.imageReadFailed': {
    en: 'The selected image could not be read.',
    'pt-BR': 'Não foi possível ler a imagem selecionada.',
  },
  'imports.imageCanvasUnsupported': {
    en: 'This browser cannot process images.',
    'pt-BR': 'Este navegador não consegue processar imagens.',
  },
  'imports.calibrationDistanceRequired': {
    en: 'Enter a real-world distance greater than zero.',
    'pt-BR': 'Informe uma distância real maior que zero.',
  },
  'imports.calibrationPointsTooClose': {
    en: 'Mark two points farther apart on the image.',
    'pt-BR': 'Marque dois pontos mais afastados na imagem.',
  },
  'imports.calibrationScaleImplausible': {
    en: 'The resulting scale ({scale} m/px) is outside what is expected for a kart circuit.',
    'pt-BR': 'A escala resultante ({scale} m/px) está fora do esperado para uma pista de kart.',
  },
})
