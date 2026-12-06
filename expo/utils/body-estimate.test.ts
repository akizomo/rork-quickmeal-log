import { estimateBodyCell } from './body-estimate';

describe('estimateBodyCell', () => {
  it('男性基準: BMI から脂肪の段を選び、筋量はふつうにする', () => {
    expect(estimateBodyCell('male_basis', 170, 58)).toEqual({ muscle: 1, fat: 0 }); // BMI 20.1
    expect(estimateBodyCell('male_basis', 170, 68)).toEqual({ muscle: 1, fat: 1 }); // BMI 23.5
    expect(estimateBodyCell('male_basis', 170, 75)).toEqual({ muscle: 1, fat: 2 }); // BMI 26.0
    expect(estimateBodyCell('male_basis', 170, 110)).toEqual({ muscle: 1, fat: 2 });
  });
  it('ふつうの行の下限より低いときは、筋量・脂肪とも少なめ', () => {
    expect(estimateBodyCell('male_basis', 175, 54)).toEqual({ muscle: 0, fat: 0 }); // BMI 17.6
    expect(estimateBodyCell('female_basis', 160, 44)).toEqual({ muscle: 0, fat: 0 }); // BMI 17.2
  });
  it('女性基準は女性の表を使う', () => {
    expect(estimateBodyCell('female_basis', 160, 55)).toEqual({ muscle: 1, fat: 1 }); // BMI 21.5
    // 段のあいだ (23〜24) は手前の段
    expect(estimateBodyCell('female_basis', 160, 60)).toEqual({ muscle: 1, fat: 1 }); // BMI 23.4
  });
  it('入力が足りないときは選ばない', () => {
    expect(estimateBodyCell(null, 170, 68)).toBeNull();
    expect(estimateBodyCell('male_basis', null, 68)).toBeNull();
    expect(estimateBodyCell('male_basis', 170, 0)).toBeNull();
  });
});
