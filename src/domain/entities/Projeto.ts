import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';
import { TipoCaptacao, PapelRequerido, Localizacao } from './types';

/**
 * Projeto audiovisual submetido por um produtor para composição de equipe.
 * Nó raiz da estrutura visitada pelos Visitors de validação/relatório.
 */
@Entity('projetos')
export class Projeto {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 200 })
  titulo!: string;

  @Column({ type: 'varchar', length: 100 })
  genero!: string;

  @Column({ type: 'int' })
  duracaoEstimadaMinutos!: number;

  @Column({ type: 'float' })
  orcamentoTotal!: number;

  @Column({ type: 'timestamp' })
  dataEntrega!: Date;

  @Column({ type: 'enum', enum: TipoCaptacao })
  tipoCaptacao!: TipoCaptacao;

  @Column({ type: 'simple-json' })
  localizacao!: Localizacao;

  @Column({ type: 'simple-json' })
  papeisRequeridos!: PapelRequerido[];

  @Column({ type: 'varchar', length: 100 })
  produtorId!: string;

  @Column({ type: 'varchar', length: 50, default: 'similaridade_cosseno' })
  estrategiaRecomendacao!: string;

  constructor(parcial?: Partial<Projeto>) {
    if (parcial) Object.assign(this, parcial);
    if (!this.papeisRequeridos) this.papeisRequeridos = [];
  }

  /** Orçamento máximo sugerido para um papel específico, proporcional ao seu peso. */
  orcamentoMaximoParaPapel(papel: string): number {
    const requerido = this.papeisRequeridos.find((p) => p.papel === papel);
    if (!requerido) return 0;
    const somaPesos = this.papeisRequeridos.reduce((acc, p) => acc + p.pesoImportancia, 0);
    if (somaPesos === 0) return 0;
    return (requerido.pesoImportancia / somaPesos) * this.orcamentoTotal;
  }
}
