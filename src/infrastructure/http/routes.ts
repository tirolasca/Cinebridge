import { FastifyInstance } from 'fastify';
import { Container } from './container';
import { Projeto } from '../../domain/entities/Projeto';
import { schemaProjetoRequisicao } from './schemas';

interface CorpoProjetoRequisicao {
  titulo: string;
  genero: string;
  duracaoEstimadaMinutos: number;
  orcamentoTotal: number;
  dataEntrega: string;
  tipoCaptacao: 'DOCUMENTARIO' | 'FICCAO' | 'ANIMACAO';
  localizacao: { latitude: number; longitude: number; cidade: string };
  papeisRequeridos: Array<{ papel: string; pesoImportancia: number }>;
  produtorId: string;
  estrategiaRecomendacao?: string;
}

/**
 * Registra as rotas REST do microsserviço de recomendação e orquestração
 * de equipes. Endpoint principal: POST /projetos/recomendacao, que aceita
 * um projeto, aplica a estratégia configurada e retorna a equipe recomendada.
 */
export async function registrarRotas(app: FastifyInstance, container: Container): Promise<void> {
  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/estrategias', async () => ({
    disponiveis: container.estrategiaFactory.listarNomesDisponiveis()
  }));

  app.post<{ Body: CorpoProjetoRequisicao }>(
    '/projetos/recomendacao',
    { schema: { body: schemaProjetoRequisicao } },
    async (request, reply) => {
      const corpo = request.body;

      const projeto = new Projeto({
        titulo: corpo.titulo,
        genero: corpo.genero,
        duracaoEstimadaMinutos: corpo.duracaoEstimadaMinutos,
        orcamentoTotal: corpo.orcamentoTotal,
        dataEntrega: new Date(corpo.dataEntrega),
        tipoCaptacao: corpo.tipoCaptacao as Projeto['tipoCaptacao'],
        localizacao: corpo.localizacao,
        papeisRequeridos: corpo.papeisRequeridos as Projeto['papeisRequeridos'],
        produtorId: corpo.produtorId,
        estrategiaRecomendacao: corpo.estrategiaRecomendacao ?? 'similaridade_cosseno'
      });

      try {
        const recomendacao = await container.motorDeRecomendacao.gerarRecomendacao(projeto);
        return reply.code(201).send(recomendacao);
      } catch (erro) {
        request.log.error(erro);
        return reply.code(422).send({
          erro: 'Não foi possível gerar a recomendação',
          detalhe: erro instanceof Error ? erro.message : 'Erro desconhecido'
        });
      }
    }
  );
}
