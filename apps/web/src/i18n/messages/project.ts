import { defineMessages } from '../locales'

export const project = defineMessages({
  'project.backgroundTooLarge': {
    en: 'The background image was too large for the file; the geometry and calibration were saved.',
    'pt-BR': 'A imagem de fundo era grande demais para o arquivo; a geometria e a calibração foram salvas.',
  },
  'project.invalidNumber': {
    en: '{field} must be a valid number.',
    'pt-BR': '{field} precisa ser um número válido.',
  },
  'project.field.width': { en: 'Width', 'pt-BR': 'Largura' },
  'project.field.imageWidth': { en: 'Image width', 'pt-BR': 'Largura da imagem' },
  'project.field.imageHeight': { en: 'Image height', 'pt-BR': 'Altura da imagem' },
  'project.field.pointX': { en: 'Point {index} x', 'pt-BR': 'Ponto {index} x' },
  'project.field.pointY': { en: 'Point {index} y', 'pt-BR': 'Ponto {index} y' },
  'project.field.power': { en: 'Power', 'pt-BR': 'Potência' },
  'project.field.kartMass': { en: 'Kart mass', 'pt-BR': 'Massa do kart' },
  'project.field.driverMass': { en: 'Driver mass', 'pt-BR': 'Massa do piloto' },
  'project.field.topSpeed': { en: 'Top speed', 'pt-BR': 'Velocidade máxima' },
  'project.field.grip': { en: 'Grip', 'pt-BR': 'Aderência' },
  'project.field.braking': { en: 'Braking', 'pt-BR': 'Frenagem' },
  'project.field.safetyMargin': { en: 'Safety margin', 'pt-BR': 'Margem de segurança' },
  'project.field.sampleCount': { en: 'Samples', 'pt-BR': 'Amostras' },
  'project.field.totalMass': { en: 'Total mass', 'pt-BR': 'Massa total' },
  'project.malformedBackground': {
    en: "The project's background is malformed.",
    'pt-BR': 'O plano de fundo do projeto está mal formado.',
  },
  'project.invalidBackgroundDimensions': {
    en: 'The background image dimensions are invalid.',
    'pt-BR': 'As dimensões da imagem de fundo são inválidas.',
  },
  'project.invalidBackgroundScale': {
    en: 'The background image scale is invalid.',
    'pt-BR': 'A escala da imagem de fundo é inválida.',
  },
  'project.exceedsSizeLimit': {
    en: 'The project exceeds the 1 MiB limit.',
    'pt-BR': 'O projeto excede o limite de 1 MiB.',
  },
  'project.invalidJson': {
    en: 'The file does not contain valid JSON.',
    'pt-BR': 'O arquivo não contém JSON válido.',
  },
  'project.notAnObject': {
    en: 'The file contains valid JSON, but not a project object.',
    'pt-BR': 'O arquivo contém JSON válido, mas não um objeto de projeto.',
  },
  'project.missingVersion': { en: 'missing', 'pt-BR': 'ausente' },
  'project.unreadableVersion': { en: 'not a version string', 'pt-BR': 'não é uma versão' },
  'project.unsupportedVersion': {
    en: 'Unsupported project version: {version}.',
    'pt-BR': 'Versão de projeto não suportada: {version}.',
  },
  'project.invalidMetadata': {
    en: 'The project metadata is missing or invalid.',
    'pt-BR': 'Os metadados do projeto estão ausentes ou inválidos.',
  },
  'project.missingCenterline': {
    en: 'The file must contain a centerline with at least 4 points.',
    'pt-BR': 'O arquivo precisa conter uma linha central com pelo menos 4 pontos.',
  },
  'project.missingKartOrSimulation': {
    en: 'The file is missing the kart and simulation settings.',
    'pt-BR': 'O arquivo não contém kart e configuração de simulação.',
  },
  'project.unsupportedCoordinateSystem': {
    en: "The project's coordinate system is not supported.",
    'pt-BR': 'O sistema de coordenadas do projeto não é suportado.',
  },
  'project.invalidDirection': {
    en: 'The track direction must be clockwise or counterclockwise.',
    'pt-BR': 'O sentido da pista precisa ser horário ou anti-horário.',
  },
  'project.unsupportedModel': {
    en: "The project's kart model or solver is not supported.",
    'pt-BR': 'O modelo de kart ou solver do projeto não é suportado.',
  },
  'project.invalidPoint': {
    en: 'Point {index} is invalid.',
    'pt-BR': 'Ponto {index} inválido.',
  },
  'project.massMismatch': {
    en: "Total mass doesn't match the sum of kart and driver mass.",
    'pt-BR': 'A massa total não corresponde à soma do kart e do piloto.',
  },
  'project.warningMvpEstimate': {
    en: 'An estimate from a simplified model: a flat, dry track and a kart treated as one point. Check each braking point gradually on track.',
    'pt-BR':
      'Uma estimativa de um modelo simplificado: pista plana e seca e o kart tratado como um ponto. Confira cada ponto de frenagem aos poucos na pista.',
  },
  'project.warningNarrowTrack': {
    en: "Narrow track: there's little margin available to adjust the racing line.",
    'pt-BR': 'Pista estreita: a margem disponível para ajustar a trajetória é pequena.',
  },
  'project.warningSolverFallback': {
    en: 'The minimum-bending engine could not solve this track, so the lap was estimated with the coarser anchor model. Expect a few per cent of difference.',
    'pt-BR':
      'O motor de curvatura mínima não conseguiu resolver esta pista, então a volta foi estimada com o modelo de âncoras, mais grosseiro. Espere alguns por cento de diferença.',
  },
  'project.warningNotConverged': {
    en: 'The line solver stopped at its iteration limit before it converged, so this is not the smoothest line there is.',
    'pt-BR':
      'O solver da linha parou no limite de iterações, antes de convergir, então esta não é a linha mais suave que existe.',
  },
  'project.warningEdgeGap': {
    en: 'The line comes within {gap} cm of the edge. Your margin asks for {margin} cm, and the solver could not keep it here.',
    'pt-BR':
      'A linha chega a {gap} cm da borda. Sua margem pede {margin} cm, e o solver não conseguiu mantê-la aqui.',
  },
  // No "widen the track" or "lower the margin": of 70 random tracks that ended
  // up here, each of those cured three. Nearly all of them have a corner tighter
  // than half their own width.
  'project.warningOverEdge': {
    en: 'On this line the kart hangs {overlap} cm over the edge: the solver could not keep it on the track. Look for a corner that is too tight.',
    'pt-BR':
      'Nesta linha o kart passa {overlap} cm da borda: o solver não conseguiu mantê-lo na pista. Procure uma curva fechada demais.',
  },
})
