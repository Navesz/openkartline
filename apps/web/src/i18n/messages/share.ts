import { defineMessages } from '../locales'

export const share = defineMessages({
  'share.copyLink': { en: 'Copy link', 'pt-BR': 'Copiar link' },
  'share.copied': { en: 'Link copied', 'pt-BR': 'Link copiado' },
  // On a phone, where the system has its own sheet of places to send things.
  'share.send': { en: 'Share', 'pt-BR': 'Enviar' },
  'share.copyDone': {
    en: 'Link copied. It opens this track with this kart.',
    'pt-BR': 'Link copiado. Ele abre esta pista com este kart.',
  },
  'share.copyDoneNoPhoto': {
    en: 'Link copied. It opens this track with this kart. The photo stays here: to send that too, save the project file.',
    'pt-BR':
      'Link copiado. Ele abre esta pista com este kart. A foto fica aqui: para enviá-la também, salve o arquivo do projeto.',
  },
  'share.copyFailed': {
    en: 'Your browser did not allow the copy. Nothing was copied: select the link below and copy it yourself.',
    'pt-BR':
      'Seu navegador não permitiu a cópia. Nada foi copiado: selecione o link abaixo e copie você mesmo.',
  },
  'share.linkAria': { en: 'Link to this lap', 'pt-BR': 'Link desta volta' },

  'share.opened': { en: '{name} opened from a link.', 'pt-BR': '{name} aberto por um link.' },
  'share.openFailed': {
    en: 'The lap in this link could not be opened.',
    'pt-BR': 'Não foi possível abrir a volta deste link.',
  },
  'share.linkDamaged': {
    en: 'The link is incomplete or was changed on the way. Ask for it again.',
    'pt-BR': 'O link está incompleto ou foi alterado no caminho. Peça de novo.',
  },
  'share.linkTooLong': {
    en: 'The link is longer than any this app makes.',
    'pt-BR': 'O link é maior do que qualquer um que este app gera.',
  },
  'share.circuitNotFetched': {
    en: 'The circuit could not be fetched. Check your connection and open the link again.',
    'pt-BR': 'Não foi possível buscar a pista. Confira sua conexão e abra o link de novo.',
  },
  'share.linkUnknownName': {
    en: 'It names a circuit or a kart class that is not in this app.',
    'pt-BR': 'Ele cita uma pista ou categoria de kart que não existe neste app.',
  },
})
