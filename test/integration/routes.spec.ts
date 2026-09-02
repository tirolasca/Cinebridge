import Fastify, { FastifyInstance } from 'fastify';
import { registrarRotas } from '../../src/infrastructure/http/routes';
import { EstrategiaRecomendacaoFactory } from '../../src/domain/strategies/EstrategiaRecomendacaoFactory';
import { OrquestradorPadrao } from '../../src/application/orchestrator/OrquestradorPadrao';
import { OrquestradorReavaliacao } from '../../src/application/orchestrator/OrquestradorReavaliacao';
import { SujeitoDeEventos } from '../../src/domain/events/Observer';
import { MotorDeRecomendacao } from '../../src/application/services/MotorDeRecomendacao';
import { ServicoDeConvites } from '../../src/application/services/ServicoDeConvites';
import { RepositorioProfissionais } from '../../src/application/services/RepositorioProfissionais';
import { Profissional } from '../../src/domain/entities/Profissional';
import { PapelTecnico } from '../../src/domain/entities/types';
import { criarProfissional, criarCompetencia } from '../fixtures/builders';
import { Container } from '../../src/infrastructure/http/container';

class RepositorioEmMemoria implements RepositorioProfissionais {
  constructor(private readonly dados: Map<PapelTecnico, Profissional[]>) {}
  async buscarPorPapel(papel: PapelTecnico): Promise<Profissional[]> {
    return this.dados.get(papel) ?? [];
  }
}

function montarContainerDeTeste(): Container {
  const sujeitoDeEventos = new SujeitoDeEventos();
  const dados = new Map<PapelTecnico, Profissional[]>([
    [
      PapelTecnico.DIRETOR,
      [criarProfissional({ nome: 'Diretor Teste', competencias: [criarCompetencia('direcao_atores', 0.9)] })]
    ],
    [
      PapelTecnico.EDITOR,
      [criarProfissional({ nome: 'Editor Teste', competencias: [criarCompetencia('edicao_avancada', 0.9)] })]
    ]
  ]);
  const repositorioProfissionais = new RepositorioEmMemoria(dados);
  const estrategiaFactory = new EstrategiaRecomendacaoFactory();
  const orquestradorPadrao = new OrquestradorPadrao();
  const orquestradorReavaliacao = new OrquestradorReavaliacao();

  const motorDeRecomendacao = new MotorDeRecomendacao(
    estrategiaFactory,
    orquestradorPadrao,
    repositorioProfissionais,
    sujeitoDeEventos
  );
  const motorDeReavaliacao = new MotorDeRecomendacao(
    estrategiaFactory,
    orquestradorReavaliacao,
    repositorioProfissionais,
    sujeitoDeEventos
  );
  const servicoDeConvites = new ServicoDeConvites(sujeitoDeEventos);

  return {
    sujeitoDeEventos,
    repositorioProfissionais,
    estrategiaFactory,
    motorDeRecomendacao,
    motorDeReavaliacao,
    servicoDeConvites
  };
}

describe('Rotas HTTP — POST /projetos/recomendacao', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = Fastify();
    await registrarRotas(app, montarContainerDeTeste());
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /health responde status ok', async () => {
    const resposta = await app.inject({ method: 'GET', url: '/health' });
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toEqual({ status: 'ok' });
  });

  it('GET /estrategias lista as estratégias disponíveis', async () => {
    const resposta = await app.inject({ method: 'GET', url: '/estrategias' });
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().disponiveis.sort()).toEqual(
      ['filtragem_colaborativa', 'orcamento_reduzido', 'similaridade_cosseno'].sort()
    );
  });

  it('POST /projetos/recomendacao aceita um projeto válido e retorna a equipe recomendada', async () => {
    const payload = {
      titulo: 'Curta de teste',
      genero: 'drama',
      duracaoEstimadaMinutos: 15,
      orcamentoTotal: 20000,
      dataEntrega: '2027-01-01T00:00:00.000Z',
      tipoCaptacao: 'FICCAO',
      localizacao: { latitude: -23.5, longitude: -46.6, cidade: 'São Paulo' },
      papeisRequeridos: [
        { papel: 'DIRETOR', pesoImportancia: 0.5 },
        { papel: 'EDITOR', pesoImportancia: 0.5 }
      ],
      produtorId: 'produtor-1',
      estrategiaRecomendacao: 'similaridade_cosseno'
    };

    const resposta = await app.inject({ method: 'POST', url: '/projetos/recomendacao', payload });

    expect(resposta.statusCode).toBe(201);
    const corpo = resposta.json();
    expect(corpo.itens).toHaveLength(2);
    expect(corpo.estrategiaUtilizada).toBe('similaridade_cosseno');
  });

  it('POST /projetos/recomendacao retorna 400 para payload inválido (schema Fastify)', async () => {
    const payloadInvalido = { titulo: 'Sem os demais campos obrigatórios' };

    const resposta = await app.inject({ method: 'POST', url: '/projetos/recomendacao', payload: payloadInvalido });

    expect(resposta.statusCode).toBe(400);
  });

  it('POST /projetos/recomendacao retorna 422 quando o orçamento é inválido para o domínio', async () => {
    const payload = {
      titulo: 'Projeto sem orçamento',
      genero: 'drama',
      duracaoEstimadaMinutos: 15,
      orcamentoTotal: 0.01,
      dataEntrega: '2020-01-01T00:00:00.000Z', // data no passado -> falha na validação de domínio
      tipoCaptacao: 'FICCAO',
      localizacao: { latitude: -23.5, longitude: -46.6, cidade: 'São Paulo' },
      papeisRequeridos: [{ papel: 'DIRETOR', pesoImportancia: 1 }],
      produtorId: 'produtor-1'
    };

    const resposta = await app.inject({ method: 'POST', url: '/projetos/recomendacao', payload });

    expect(resposta.statusCode).toBe(422);
    expect(resposta.json().erro).toBeDefined();
  });
});
