-- Número de pessoas desabrigadas, base da demanda `por_pessoa_desabrigada`.
--
-- Nulo = não informado: as linhas anteriores ficam assim, e o cálculo segue
-- usando o total de afetadas até alguém informar. Só acrescenta uma coluna, então
-- a versão anterior da aplicação continua funcionando com ela.
--
-- A aplicação nova LÊ esta coluna: aplicar ANTES do deploy. `IF NOT EXISTS`
-- permite rodar o comando à mão no console do Neon sem quebrar o `db:migrate`.
ALTER TABLE "crise_variaveis" ADD COLUMN IF NOT EXISTS "total_pessoas_desabrigadas" integer;
