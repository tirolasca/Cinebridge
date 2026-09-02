import { DataSource } from 'typeorm';
import { RepositorioProfissionais } from '../../application/services/RepositorioProfissionais';
import { Profissional } from '../../domain/entities/Profissional';
import { PapelTecnico } from '../../domain/entities/types';

/**
 * Adaptador de infraestrutura: implementa a porta RepositorioProfissionais
 * usando TypeORM/PostgreSQL. Mantém a camada de aplicação desacoplada de
 * detalhes de persistência (inversão de dependência).
 */
export class RepositorioProfissionaisTypeOrm implements RepositorioProfissionais {
  constructor(private readonly dataSource: DataSource) {}

  async buscarPorPapel(papel: PapelTecnico): Promise<Profissional[]> {
    const repositorio = this.dataSource.getRepository(Profissional);
    return repositorio.find({
      where: { especialidadePrincipal: papel },
      relations: { competencias: true, avaliacoes: true }
    });
  }
}
