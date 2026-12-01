/*
 * Copyright (c) 2026 The Ontario Institute for Cancer Research. All rights reserved
 *
 * This program and the accompanying materials are made available under the terms of
 * the GNU Affero General Public License v3.0. You should have received a copy of the
 * GNU Affero General Public License along with this program.
 *  If not, see <http://www.gnu.org/licenses/>.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
 * EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES
 * OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT
 * SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT,
 * INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED
 * TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS;
 * OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER
 * IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN
 * ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import { expect } from 'chai';
import type { DataRecordValue, SchemaField } from '@overture-stack/lectern-dictionary';
import { normalizeFieldValue } from '../../src/normalizeValues';
import { parseFieldValue } from '../../src/parseValues';
import { fieldStringNoRestriction } from '../fixtures/fields/noRestrictions/fieldStringNoRestriction';
import { fieldNumberNoRestriction } from '../fixtures/fields/noRestrictions/fieldNumberNoRestriction';
import { fieldIntegerNoRestriction } from '../fixtures/fields/noRestrictions/fieldIntegerNoRestriction';
import { fieldBooleanNoRestriction } from '../fixtures/fields/noRestrictions/fieldBooleanNoRestriction';
import { fieldStringArrayRequired } from '../fixtures/fields/simpleRestrictions/string/fieldStringArrayRequired';
import { fieldNumberArrayCodeList } from '../fixtures/fields/simpleRestrictions/number/fieldNumberArrayCodeList';
import { fieldBooleanArrayRequired } from '../fixtures/fields/simpleRestrictions/boolean/fieldBooleanArrayRequired';
import { fieldStringCodeList } from '../fixtures/fields/simpleRestrictions/string/fieldStringCodeList';
import { fieldStringArrayCodeList } from '../fixtures/fields/simpleRestrictions/string/fieldStringArrayCodeList';
import { fieldStringRequiredConditionalRange } from '../fixtures/fields/conditionalRestrictions/fieldStringRequiredConditionalRange';
import { codeListString } from '../fixtures/restrictions/codeListsFixtures';

describe('Normalize Values - normalizeFieldValue', () => {
	describe('Single Value Fields', () => {
		it('Trims whitespace from string values', () => {
			const result = normalizeFieldValue('   hello world  ', fieldStringNoRestriction);
			expect(result.success).true;
			expect(result.data).equal('hello world');
		});
		it('Updates string to match formatting of codeList value, case insensitive', () => {
			const result = normalizeFieldValue('  bAnAnA ', fieldStringCodeList);
			expect(result.success).true;
			expect(result.data).equal(codeListString[1]);
		});
		it('Updates string to match formatting of codeList value inside conditional restrictions', () => {
			const result = normalizeFieldValue(' LARGE ', fieldStringRequiredConditionalRange);
			expect(result.success).true;
			expect(result.data).equal('large');
		});
		it('Returns trimmed value unchanged when it does not match a codeList value', () => {
			const result = normalizeFieldValue(' elephant ', fieldStringCodeList);
			expect(result.success).true;
			expect(result.data).equal('elephant');
		});
		it('Converts empty and whitespace only strings to `undefined`', () => {
			expect(normalizeFieldValue('', fieldStringNoRestriction).data).undefined;
			expect(normalizeFieldValue('  	 ', fieldStringNoRestriction).success).true;
			expect(normalizeFieldValue('  	 ', fieldStringNoRestriction).data).undefined;
			expect(normalizeFieldValue('  ', fieldNumberNoRestriction).success).true;
			expect(normalizeFieldValue('  ', fieldNumberNoRestriction).data).undefined;
		});
		it('Returns number, boolean, and `undefined` values unchanged', () => {
			expect(normalizeFieldValue(12.34, fieldNumberNoRestriction).data).equal(12.34);
			expect(normalizeFieldValue(-5, fieldIntegerNoRestriction).data).equal(-5);
			expect(normalizeFieldValue(false, fieldBooleanNoRestriction).data).equal(false);
			expect(normalizeFieldValue(undefined, fieldStringNoRestriction).success).true;
			expect(normalizeFieldValue(undefined, fieldStringNoRestriction).data).undefined;
		});
		it('Does not convert string values to the field type', () => {
			const numberResult = normalizeFieldValue(' 12 ', fieldNumberNoRestriction);
			expect(numberResult.success).true;
			expect(numberResult.data).equal('12');

			const booleanResult = normalizeFieldValue('TRUE', fieldBooleanNoRestriction);
			expect(booleanResult.success).true;
			expect(booleanResult.data).equal('TRUE');
		});
	});
	describe('Arrays', () => {
		it('Trims each string in an array', () => {
			const result = normalizeFieldValue(['  first', 'second  ', ' third '], fieldStringArrayRequired);
			expect(result.success).true;
			expect(result.data).deep.equal(['first', 'second', 'third']);
		});
		it('Updates each string to match formatting of codeList values', () => {
			const result = normalizeFieldValue(
				['apple', ' BANANA', 'carrot ', 'donut', 'elephant'],
				fieldStringArrayCodeList,
			);
			expect(result.success).true;
			expect(result.data).deep.equal([...codeListString, 'elephant']);
		});
		it('Returns empty array unchanged', () => {
			const result = normalizeFieldValue([], fieldStringArrayRequired);
			expect(result.success).true;
			expect(result.data).deep.equal([]);
		});
		it('Converts empty and whitespace only strings to `[]` for array fields', () => {
			expect(normalizeFieldValue('', fieldStringArrayRequired).success).true;
			expect(normalizeFieldValue('', fieldStringArrayRequired).data).deep.equal([]);
			expect(normalizeFieldValue('  ', fieldNumberArrayCodeList).success).true;
			expect(normalizeFieldValue('  ', fieldNumberArrayCodeList).data).deep.equal([]);
		});
		it('Returns number and boolean arrays unchanged', () => {
			expect(normalizeFieldValue([1, 2.5, -3], fieldNumberArrayCodeList).data).deep.equal([1, 2.5, -3]);
			expect(normalizeFieldValue([true, false], fieldBooleanArrayRequired).data).deep.equal([true, false]);
		});
		it('Rejects arrays with an empty or whitespace only item, with the same failure as parsing', () => {
			const normalizeResult = normalizeFieldValue(['first', '   ', 'third'], fieldStringArrayRequired);
			const parseResult = parseFieldValue('first,   ,third', fieldStringArrayRequired);
			expect(normalizeResult.success).false;
			expect(normalizeResult).deep.equal(parseResult);

			expect(normalizeFieldValue(['first', ''], fieldStringArrayRequired).success).false;
		});
		it('Rejects arrays with an `undefined` item', () => {
			// Typed data from an external source can contain `undefined` items that the array types do not allow. The type
			// assertion is required to pass such a value to the function.
			const valueWithUndefinedItem: unknown[] = ['first', undefined];
			const result = normalizeFieldValue(valueWithUndefinedItem as string[], fieldStringArrayRequired);
			expect(result.success).false;
		});
	});
	describe('Consistency with parseFieldValue', () => {
		const matchingInputs: { stringInput: string; typedInput: DataRecordValue; field: SchemaField }[] = [
			{ stringInput: '  banana ', typedInput: '  banana ', field: fieldStringCodeList },
			{ stringInput: ' LARGE', typedInput: ' LARGE', field: fieldStringRequiredConditionalRange },
			{ stringInput: '  any value ', typedInput: '  any value ', field: fieldStringNoRestriction },
			{ stringInput: '   ', typedInput: '   ', field: fieldStringNoRestriction },
			{ stringInput: ' 12.5 ', typedInput: 12.5, field: fieldNumberNoRestriction },
			{
				stringInput: 'apple, BANANA ,carrot,elephant',
				typedInput: ['apple', ' BANANA ', 'carrot', 'elephant'],
				field: fieldStringArrayCodeList,
			},
			{ stringInput: '  ', typedInput: [], field: fieldStringArrayCodeList },
			{ stringInput: '1, 2.5', typedInput: [1, 2.5], field: fieldNumberArrayCodeList },
			{ stringInput: 'TRUE,false', typedInput: [true, false], field: fieldBooleanArrayRequired },
		];
		matchingInputs.forEach(({ stringInput, typedInput, field }) => {
			it(`Parsing ${JSON.stringify(stringInput)} matches normalizing ${JSON.stringify(typedInput)} for field ${field.name}`, () => {
				expect(parseFieldValue(stringInput, field)).deep.equal(normalizeFieldValue(typedInput, field));
			});
		});
	});
});
