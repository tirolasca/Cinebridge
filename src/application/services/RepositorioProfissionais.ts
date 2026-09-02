import { Profissional } from '../../domain/entities/Profissional';
import { PapelTecnico } from '../../domain/entities/types';

/**
 * Porta (interface) de acesso ao repositório de profissionais, seguindo
 * inversão de dependência: a camada de aplicação depende desta abstração,
 * e a infraestrutura (TypeORM/PostgreSQL) fornece a implementação concreta.
 */
export interface RepositorioProfissionais {
  buscarPorPapel(papel: PapelTecnico): Promise<Profissional[]>;
}
