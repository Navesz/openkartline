import { defineMessages } from '../locales'

export const search = defineMessages({
  'search.keptNotFaster': {
    en: 'The search found nothing faster than the smooth line, so that line stays.',
    'pt-BR': 'A busca não achou nada mais rápido que a linha suave, então ela fica.',
  },
  'search.keptEdge': {
    en: 'The faster line comes closer to the edge than your margin allows, so the smooth line stays.',
    'pt-BR': 'A linha mais rápida chega mais perto da borda do que a sua margem permite, então a suave fica.',
  },
  'search.keptNoRoom': {
    en: 'In one corner even the middle of the road is closer to an edge than your margin allows, so the search has nowhere to start. The smooth line stays.',
    'pt-BR':
      'Em uma curva at� o meio da pista fica mais perto de uma borda do que a sua margem permite, ent�o a busca n�o tem de onde partir. A linha suave fica.',
  },
})
