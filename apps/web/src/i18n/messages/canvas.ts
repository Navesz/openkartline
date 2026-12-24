import { defineMessages } from '../locales'

export const canvas = defineMessages({
  'canvas.sectionLabel': { en: 'Track map', 'pt-BR': 'Mapa da pista' },
  'canvas.toolbarLabel': { en: 'Map tools', 'pt-BR': 'Ferramentas do mapa' },
  'canvas.editTrackTitle': { en: 'Edit the track (V)', 'pt-BR': 'Editar a pista (V)' },
  'canvas.editTrack': { en: 'Edit track', 'pt-BR': 'Editar pista' },
  'canvas.doneTitle': { en: 'Finish editing (Esc)', 'pt-BR': 'Terminar a edição (Esc)' },
  'canvas.done': { en: 'Done', 'pt-BR': 'Pronto' },
  'canvas.toolEditTitle': { en: 'Drag points (V)', 'pt-BR': 'Arrastar pontos (V)' },
  'canvas.toolEdit': { en: 'Drag points', 'pt-BR': 'Arrastar pontos' },
  'canvas.toolAddTitle': { en: 'Add point (A)', 'pt-BR': 'Adicionar ponto (A)' },
  'canvas.toolAdd': { en: 'Add point', 'pt-BR': 'Adicionar ponto' },
  'canvas.toolCalibrateTitle': { en: 'Calibrate image scale (C)', 'pt-BR': 'Calibrar escala da imagem (C)' },
  'canvas.toolCalibrate': { en: 'Calibrate', 'pt-BR': 'Calibrar' },
  'canvas.fitTitle': { en: 'Fit track to view', 'pt-BR': 'Enquadrar pista' },
  'canvas.fit': { en: 'Fit', 'pt-BR': 'Enquadrar' },
  'canvas.play': { en: 'Watch the lap', 'pt-BR': 'Ver a volta' },
  'canvas.stop': { en: 'Stop', 'pt-BR': 'Parar' },
  'canvas.hintEdit': {
    en: 'Drag a point to change the track. Drag anywhere else to move the map.',
    'pt-BR': 'Arraste um ponto para mudar a pista. Arraste fora deles para mover o mapa.',
  },
  'canvas.hintAdd': {
    en: 'Click where the new point goes.',
    'pt-BR': 'Clique onde o novo ponto deve ficar.',
  },
  'canvas.hintCalibrateStart': {
    en: 'Click two points you know the distance between, such as the ends of the start straight.',
    'pt-BR': 'Clique em dois pontos cuja distância você conhece, como as pontas da reta de largada.',
  },
  'canvas.hintCalibrateScale': {
    en: 'The scale is {scale} m/px. Click two points to set it again.',
    'pt-BR': 'A escala é {scale} m/px. Clique em dois pontos para refazer.',
  },
  'canvas.trackAria': {
    en: '{name} layout with {count} control points',
    'pt-BR': 'Traçado {name} com {count} pontos de controle',
  },
  'canvas.calibrationLabel': {
    en: 'Real distance between the marked points',
    'pt-BR': 'Distância real entre os pontos marcados',
  },
  'canvas.calibrationApply': { en: 'Apply scale', 'pt-BR': 'Aplicar escala' },
  'canvas.calibrationCancel': { en: 'Cancel', 'pt-BR': 'Cancelar' },
  'canvas.calibrationNote': {
    en: 'The layout over the image will be converted from pixels to metres.',
    'pt-BR': 'O traçado sobre a imagem será convertido de pixels para metros.',
  },
  'canvas.calibrationInvalid': { en: 'Invalid calibration.', 'pt-BR': 'Calibração inválida.' },
  'canvas.start': { en: 'Start', 'pt-BR': 'Largada' },
  'canvas.legendLabel': { en: 'Legend', 'pt-BR': 'Legenda' },
  'canvas.legendBrake': { en: 'Brake', 'pt-BR': 'Freio' },
  'canvas.legendCoast': { en: 'Coast', 'pt-BR': 'Sem pedal' },
  'canvas.legendThrottle': { en: 'Throttle', 'pt-BR': 'Acelerador' },
  // What a tap on a corner says, on a phone, in the words the table copies as.
  'canvas.readoutBrake': { en: 'Brake at {distance} m', 'pt-BR': 'Freie em {distance} m' },
  'canvas.readoutLift': { en: 'Lift off, no brakes', 'pt-BR': 'Só alivie, sem frear' },
  'canvas.readoutSpeed': { en: '{speed} km/h', 'pt-BR': '{speed} km/h' },
  'canvas.removeLastTitle': { en: 'Remove last point', 'pt-BR': 'Remover último ponto' },
  'canvas.removeLast': { en: 'Remove last', 'pt-BR': 'Remover último' },
})
