import { defineMessages } from '../locales'

export const app = defineMessages({
  'app.title': {
    en: 'OpenKartLine — know where to brake',
    'pt-BR': 'OpenKartLine — saiba onde frear',
  },
  'app.language': { en: 'Language', 'pt-BR': 'Idioma' },
  'app.skipToTrack': { en: 'Skip to the track', 'pt-BR': 'Pular para a pista' },

  // Read after the two lines below, never shown: it says where the link goes.
  'app.brandHome': { en: '— home', 'pt-BR': '— início' },
  // Same in every locale, keyed like `app.github` so the no-literals rule has
  // no exceptions to carve out.
  'app.brandName': { en: 'OpenKartLine', 'pt-BR': 'OpenKartLine' },
  'app.brandTagline': { en: 'RACING LINE LAB', 'pt-BR': 'RACING LINE LAB' },

  'app.engineConnected': { en: 'Python engine connected', 'pt-BR': 'Motor Python conectado' },
  // Where every visitor to the public demo is, so it reads as a fact and not
  // as something that went wrong.
  'app.engineLocal': { en: 'Runs in your browser', 'pt-BR': 'Roda no seu navegador' },
  'app.engineFieldRejected': {
    en: 'The engine rejected {field}: {reason}.',
    'pt-BR': 'O motor recusou {field}: {reason}.',
  },
  'app.engineHttpError': {
    en: 'The Python engine responded with HTTP {status}.',
    'pt-BR': 'O motor Python respondeu com HTTP {status}.',
  },
  'app.engineIncomplete': {
    en: 'The Python engine did not complete the simulation.',
    'pt-BR': 'O motor Python não concluiu a simulação.',
  },

  'app.projectActions': { en: 'Project actions', 'pt-BR': 'Ações do projeto' },
  'app.import': { en: 'Import', 'pt-BR': 'Importar' },
  'app.save': { en: 'Save', 'pt-BR': 'Salvar' },
  'app.github': { en: 'GitHub', 'pt-BR': 'GitHub' },
  'app.githubAria': {
    en: 'Open OpenKartLine on GitHub',
    'pt-BR': 'Abrir OpenKartLine no GitHub',
  },

  // Not a faster lap: the line below is a smooth one, and the panel says so.
  'app.introTitle': { en: 'Know where to brake.', 'pt-BR': 'Saiba onde frear.' },
  'app.introSubtitle': {
    en: 'Pick a track and a kart. Every corner gets a braking point, its slowest speed, and where to get back on the throttle.',
    'pt-BR':
      'Escolha a pista e o kart. Cada curva ganha um ponto de frenagem, a velocidade mínima e onde voltar a acelerar.',
  },
  'app.undo': { en: 'Undo (Ctrl+Z)', 'pt-BR': 'Desfazer (Ctrl+Z)' },
  'app.redo': { en: 'Redo (Ctrl+Y)', 'pt-BR': 'Refazer (Ctrl+Y)' },
  'app.restoreExample': { en: 'Restore example', 'pt-BR': 'Restaurar exemplo' },

  'app.runAgain': { en: 'Simulate again', 'pt-BR': 'Simular novamente' },

  'app.dismiss': { en: 'Close this message', 'pt-BR': 'Fechar esta mensagem' },

  'app.footerDisclaimer': {
    en: 'The simulation is an estimate. Drive within your limits and the rules of the circuit.',
    'pt-BR': 'A simulação é uma estimativa. Pilote dentro dos seus limites e das regras da pista.',
  },
  'app.footerSource': { en: 'Source code, Apache 2.0', 'pt-BR': 'Código-fonte, Apache 2.0' },

  'app.statusFetchingCircuit': { en: 'Fetching {name}…', 'pt-BR': 'Buscando {name}…' },
  'app.statusCircuitNotFetched': {
    en: '{name} could not be fetched. Check your connection and pick it again.',
    'pt-BR': 'Não foi possível buscar {name}. Confira sua conexão e escolha de novo.',
  },
  'app.statusPresetLoaded': {
    en: '{name} loaded.',
    'pt-BR': '{name} carregado.',
  },
  'app.importProjectAria': {
    en: 'Import a project file',
    'pt-BR': 'Importar um arquivo de projeto',
  },
  // States only what the app knows. Whether the photo shows this circuit is
  // for the user to judge, since nothing here looks at the picture.
  'app.statusPresetKeptImage': {
    en: 'The background image is still attached: remove it if it does not show this circuit.',
    'pt-BR': 'A imagem de fundo continua anexada: remova-a se ela não mostrar este circuito.',
  },
  'app.statusFixInputs': {
    en: 'No lap for these values. What to fix is listed in the track panel.',
    'pt-BR': 'Sem volta para estes valores. O que corrigir está listado no painel da pista.',
  },
  'app.statusSolving': { en: 'Solving the lap…', 'pt-BR': 'Calculando a volta…' },
  'app.statusSolvedApi': {
    en: 'Lap solved by the Python engine: {time}.',
    'pt-BR': 'Volta calculada pelo motor Python: {time}.',
  },
  'app.statusSolvedLocal': {
    en: 'Lap solved in your browser: {time}.',
    'pt-BR': 'Volta calculada no seu navegador: {time}.',
  },
  'app.statusSolveFailed': {
    en: 'The lap could not be solved.',
    'pt-BR': 'Não foi possível calcular a volta.',
  },
  'app.statusFixBeforeSaving': {
    en: 'Fix the highlighted fields before saving the project.',
    'pt-BR': 'Corrija os campos destacados antes de salvar o projeto.',
  },
  'app.statusProjectSaved': {
    en: 'Project .okl.json saved to your device.',
    'pt-BR': 'Projeto .okl.json salvo no seu dispositivo.',
  },
  'app.statusProjectTooLarge': {
    en: 'The project exceeds the 1 MiB limit.',
    'pt-BR': 'O projeto excede o limite de 1 MiB.',
  },
  'app.statusImportedNeedsScale': {
    en: '{name} imported. Set the image scale with the Calibrate tool to get a lap.',
    'pt-BR': '{name} importado. Defina a escala da imagem com a ferramenta Calibrar para ter uma volta.',
  },
  'app.statusImported': {
    en: '{name} imported successfully.',
    'pt-BR': '{name} importado com sucesso.',
  },
  'app.statusInvalidFile': { en: 'Invalid file.', 'pt-BR': 'Arquivo inválido.' },
  'app.statusImageAdded': {
    en: 'Image added. Set its scale: mark two points you know the distance between.',
    'pt-BR': 'Imagem adicionada. Defina a escala: marque dois pontos cuja distância você conhece.',
  },
  'app.statusImageFailed': {
    en: 'The image could not be imported.',
    'pt-BR': 'Não foi possível importar a imagem.',
  },
  'app.statusImageRemoved': {
    en: 'Background image removed.',
    'pt-BR': 'Imagem de fundo removida.',
  },
  'app.statusScaleApplied': {
    en: 'Scale applied: {scale} m/px. Now drag the points onto the track in the picture.',
    'pt-BR': 'Escala aplicada: {scale} m/px. Agora arraste os pontos para cima da pista na imagem.',
  },
  'app.statusGpsImported': {
    en: 'GPS imported: {raw} points → {kept} control points. Set the width of the track.',
    'pt-BR': 'GPS importado: {raw} pontos → {kept} de controle. Informe a largura da pista.',
  },
  'app.statusSessionImported': {
    en: '{laps} complete laps found in the GPS file. The track goes down the middle of them. Set its width.',
    'pt-BR':
      '{laps} voltas completas encontradas no arquivo de GPS. A pista passa pelo meio delas. Informe a largura.',
  },
  'app.statusGpsFailed': {
    en: 'The GPS file could not be imported.',
    'pt-BR': 'Não foi possível importar o GPS.',
  },
  // After a reload of the page, with something on it that no link says.
  'app.statusKeptLap': { en: '{name}, as you left it.', 'pt-BR': '{name}, como você deixou.' },
  'app.statusExampleRestored': { en: 'Example restored.', 'pt-BR': 'Exemplo restaurado.' },
})
