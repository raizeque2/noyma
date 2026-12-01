import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseMicroworkText } from '../src/data/pdfOs.js'

test('lê campos do texto do Microwork', () => {
  const f = parseMicroworkText('ORDEM DE SERVIÇO Nº 48213 CLIENTE: Maria das Dores CPF 000 FONE (82) 99876-5432 MODELO: CG 160 Titan PLACA QLE5D42 CONSULTOR: Paula DATA 01/12')
  assert.equal(f.number, '48213')
  assert.equal(f.customer_name, 'Maria das Dores')
  assert.equal(f.customer_phone, '82998765432')
  assert.equal(f.vehicle_model, 'CG 160 Titan')
  assert.equal(f.vehicle_plate, 'QLE5D42')
  assert.equal(f.consultant, 'Paula')
})

test('campo ausente fica vazio (nunca inventa telefone)', () => {
  const f = parseMicroworkText('texto sem nada útil')
  assert.equal(f.customer_phone, '')
  assert.equal(f.customer_name, '')
})
