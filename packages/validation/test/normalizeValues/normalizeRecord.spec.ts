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
import assert from 'assert';
import type { Schema } from '@overture-stack/lectern-dictionary';
import { normalizeRecordValues } from '../../src';
import { fieldStringNoRestriction } from '../fixtures/fields/noRestrictions/fieldStringNoRestriction';
import { fieldNumberNoRestriction } from '../fixtures/fields/noRestrictions/fieldNumberNoRestriction';
import { fieldBooleanNoRestriction } from '../fixtures/fields/noRestrictions/fieldBooleanNoRestriction';
import { fieldStringCodeList } from '../fixtures/fields/simpleRestrictions/string/fieldStringCodeList';
import { fieldStringArrayCodeList } from '../fixtures/fields/simpleRestrictions/string/fieldStringArrayCodeList';
import { fieldStringRequiredConditionalRange } from '../fixtures/fields/conditionalRestrictions/fieldStringRequiredConditionalRange';
import { codeListString } from '../fixtures/restrictions/codeListsFixtures';

const schemaNormalizeFields: Schema = {
	name: 'normalize-fields',
	fields: [
		fieldStringNoRestriction,
		fieldNumberNoRestriction,
		fieldBooleanNoRestriction,
		fieldStringCodeList,
		fieldStringArrayCodeList,
		fieldStringRequiredConditionalRange,
	],
};

describe('Normalize Values - normalizeRecordValues', () => {
	it('Successfully normalizes all fields in record', () => {
		const record = {
			[fieldStringNoRestriction.name]: '  hello world ',
			[fieldNumberNoRestriction.name]: 12.34,
			[fieldBooleanNoRestriction.name]: true,
			[fieldStringCodeList.name]: 'BANANA',
			[fieldStringArrayCodeList.name]: [' apple', 'donut ', 'elephant'],
			[fieldStringRequiredConditionalRange.name]: 'Huge',
		};
		const result = normalizeRecordValues(record, schemaNormalizeFields);
		expect(result.success).true;
		assert(result.success === true);
		expect(result.data.record).deep.equal({
			[fieldStringNoRestriction.name]: 'hello world',
			[fieldNumberNoRestriction.name]: 12.34,
			[fieldBooleanNoRestriction.name]: true,
			[fieldStringCodeList.name]: codeListString[1],
			[fieldStringArrayCodeList.name]: [codeListString[0], codeListString[3], 'elephant'],
			[fieldStringRequiredConditionalRange.name]: 'huge',
		});
	});
	it('Converts empty string values to `undefined` for single value fields and `[]` for array fields', () => {
		const record = {
			[fieldStringNoRestriction.name]: '   ',
			[fieldStringArrayCodeList.name]: '',
		};
		const result = normalizeRecordValues(record, schemaNormalizeFields);
		expect(result.success).true;
		assert(result.success === true);
		expect(result.data.record).deep.equal({
			[fieldStringNoRestriction.name]: undefined,
			[fieldStringArrayCodeList.name]: [],
		});
	});
	it('Does not convert values to the field type', () => {
		const record = {
			[fieldNumberNoRestriction.name]: ' 12 ',
		};
		const result = normalizeRecordValues(record, schemaNormalizeFields);
		expect(result.success).true;
		assert(result.success === true);
		expect(result.data.record).deep.equal({ [fieldNumberNoRestriction.name]: '12' });
	});
	it('Passes through fields that are not in the schema unchanged, without an error', () => {
		const record = {
			'unrecognized-field': '  Some Value ',
			[fieldStringCodeList.name]: 'apple',
		};
		const result = normalizeRecordValues(record, schemaNormalizeFields);
		expect(result.success).true;
		assert(result.success === true);
		expect(result.data.record).deep.equal({
			'unrecognized-field': '  Some Value ',
			[fieldStringCodeList.name]: codeListString[0],
		});
	});
	it('Failed normalization reports an error for the invalid field and keeps its original value', () => {
		const invalidArrayValue = ['apple', '   ', 'carrot'];
		const record = {
			[fieldStringCodeList.name]: ' banana ',
			[fieldStringArrayCodeList.name]: invalidArrayValue,
		};
		const result = normalizeRecordValues(record, schemaNormalizeFields);
		expect(result.success).false;
		assert(result.success === false);
		expect(result.data.record).deep.equal({
			[fieldStringCodeList.name]: codeListString[1],
			[fieldStringArrayCodeList.name]: invalidArrayValue,
		});
		expect(result.data.errors).deep.equal([
			{
				reason: 'INVALID_VALUE_TYPE',
				fieldName: fieldStringArrayCodeList.name,
				fieldValue: invalidArrayValue,
				isArray: true,
				valueType: 'string',
			},
		]);
	});
});
