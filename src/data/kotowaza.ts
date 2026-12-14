// "Câu nói hay mỗi ngày" trên Trang chủ: tục ngữ / thành ngữ Nhật (ことわざ), mỗi ngày một câu theo giờ Việt Nam.
// Furigana ghi ngay sau chữ Hán trong ngoặc nhọn: 猿{さる}も木{き}から落{お}ちる.

export type Kotowaza = {
  /** Câu có furigana dạng 漢字{かな}. */
  ja: string;
  /** Dịch sát nghĩa. */
  literal: string;
  /** Ý nghĩa, câu tương tự trong tiếng Việt nếu có. */
  meaning: string;
};

export const KOTOWAZA: Kotowaza[] = [
  { ja: '猿{さる}も木{き}から落{お}ちる', literal: 'Khỉ cũng có lúc ngã từ trên cây', meaning: 'Ai giỏi đến đâu cũng có lúc sai, giống câu "nhân vô thập toàn".' },
  { ja: '七転{ななころ}び八起{やお}き', literal: 'Ngã bảy lần, đứng dậy tám lần', meaning: 'Thất bại bao nhiêu lần cũng đứng lên được, không bỏ cuộc.' },
  { ja: '塵{ちり}も積{つ}もれば山{やま}となる', literal: 'Bụi tích lại cũng thành núi', meaning: 'Góp gió thành bão: mỗi ngày học một ít, lâu dần thành nhiều.' },
  { ja: '継続{けいぞく}は力{ちから}なり', literal: 'Kiên trì chính là sức mạnh', meaning: 'Làm đều đặn mỗi ngày sẽ tạo ra sức mạnh thật sự.' },
  { ja: '石{いし}の上{うえ}にも三年{さんねん}', literal: 'Ngồi trên đá ba năm (đá cũng ấm)', meaning: 'Kiên nhẫn đủ lâu thì việc khó cũng thành.' },
  { ja: '急{いそ}がば回{まわ}れ', literal: 'Vội thì hãy đi đường vòng', meaning: 'Dục tốc bất đạt: chậm mà chắc lại nhanh hơn.' },
  { ja: '好{す}きこそ物{もの}の上手{じょうず}なれ', literal: 'Chính vì thích nên mới giỏi', meaning: 'Thích điều gì thì sẽ giỏi điều đó.' },
  { ja: '習{なら}うより慣{な}れろ', literal: 'Học không bằng quen tay', meaning: 'Trăm hay không bằng tay quen: luyện nhiều mới thành thạo.' },
  { ja: '百聞{ひゃくぶん}は一見{いっけん}に如{し}かず', literal: 'Trăm nghe không bằng một thấy', meaning: 'Tự mình trải nghiệm hơn nghe người khác kể.' },
  { ja: '千里{せんり}の道{みち}も一歩{いっぽ}から', literal: 'Đường ngàn dặm cũng bắt đầu từ một bước', meaning: 'Việc lớn nào cũng bắt đầu từ bước nhỏ đầu tiên.' },
  { ja: '花{はな}より団子{だんご}', literal: 'Bánh dango hơn hoa', meaning: 'Coi trọng cái thực tế hơn cái đẹp bề ngoài.' },
  { ja: '猫{ねこ}に小判{こばん}', literal: 'Đưa đồng tiền vàng cho mèo', meaning: 'Đàn gảy tai trâu: đồ quý vào tay người không biết giá trị.' },
  { ja: '猫{ねこ}の手{て}も借{か}りたい', literal: 'Muốn mượn cả tay mèo', meaning: 'Bận đến mức ai giúp cũng được.' },
  { ja: '犬{いぬ}も歩{ある}けば棒{ぼう}に当{あ}たる', literal: 'Chó đi ra đường cũng có lúc vấp gậy', meaning: 'Cứ hành động thì sẽ gặp may (hoặc gặp rủi).' },
  { ja: '一石二鳥{いっせきにちょう}', literal: 'Một hòn đá, hai con chim', meaning: 'Một công đôi việc.' },
  { ja: '十人十色{じゅうにんといろ}', literal: 'Mười người mười màu', meaning: 'Mỗi người một ý, một sở thích.' },
  { ja: '一期一会{いちごいちえ}', literal: 'Một đời một lần gặp', meaning: 'Hãy trân trọng mỗi cuộc gặp vì có thể không lặp lại.' },
  { ja: '雨{あめ}降{ふ}って地{じ}固{かた}まる', literal: 'Mưa xong đất cứng lại', meaning: 'Sau khó khăn, mọi việc (và tình cảm) càng bền chặt.' },
  { ja: '三人{さんにん}寄{よ}れば文殊{もんじゅ}の知恵{ちえ}', literal: 'Ba người họp lại thành trí tuệ Văn Thù', meaning: 'Ba cây chụm lại nên hòn núi cao.' },
  { ja: '早起{はやお}きは三文{さんもん}の徳{とく}', literal: 'Dậy sớm được lợi ba đồng', meaning: 'Dậy sớm thì có lợi, làm việc hiệu quả hơn.' },
  { ja: '笑{わら}う門{かど}には福{ふく}来{き}たる', literal: 'Nhà hay cười thì phúc đến', meaning: 'Vui vẻ thì may mắn sẽ tìm đến.' },
  { ja: '口{くち}は災{わざわ}いの元{もと}', literal: 'Miệng là gốc của tai hoạ', meaning: 'Uốn lưỡi bảy lần trước khi nói.' },
  { ja: '能{のう}ある鷹{たか}は爪{つめ}を隠{かく}す', literal: 'Chim ưng giỏi thì giấu móng', meaning: 'Người tài thật sự không khoe khoang.' },
  { ja: '出{で}る杭{くい}は打{う}たれる', literal: 'Cọc nhô lên thì bị đóng xuống', meaning: 'Ai nổi bật quá dễ bị người khác soi mói.' },
  { ja: '井{い}の中{なか}の蛙{かわず}大海{たいかい}を知{し}らず', literal: 'Ếch trong giếng không biết biển lớn', meaning: 'Ếch ngồi đáy giếng: hiểu biết hạn hẹp.' },
  { ja: '案{あん}ずるより産{う}むが易{やす}し', literal: 'Sinh con dễ hơn lo lắng', meaning: 'Bắt tay làm thì dễ hơn mình tưởng.' },
  { ja: '失敗{しっぱい}は成功{せいこう}のもと', literal: 'Thất bại là gốc của thành công', meaning: 'Thất bại là mẹ thành công.' },
  { ja: '時{とき}は金{かね}なり', literal: 'Thời gian là tiền bạc', meaning: 'Hãy quý từng phút, đừng để thời gian trôi phí.' },
  { ja: '弘法{こうぼう}にも筆{ふで}の誤{あやま}り', literal: 'Cả Khổng Hải (người viết chữ đẹp) cũng có lúc viết sai', meaning: 'Người giỏi cũng có lúc nhầm.' },
  { ja: '良薬{りょうやく}は口{くち}に苦{にが}し', literal: 'Thuốc tốt thì đắng miệng', meaning: 'Thuốc đắng dã tật, sự thật mất lòng.' },
  { ja: '覆水{ふくすい}盆{ぼん}に返{かえ}らず', literal: 'Nước đổ không trở lại khay', meaning: 'Bát nước đổ đi khó lấy lại: việc đã rồi không thay đổi được.' },
  { ja: '朱{しゅ}に交{まじ}われば赤{あか}くなる', literal: 'Ở gần màu son thì thành đỏ', meaning: 'Gần mực thì đen, gần đèn thì rạng.' },
  { ja: '備{そな}えあれば憂{うれ}いなし', literal: 'Có chuẩn bị thì không lo', meaning: 'Chuẩn bị kỹ thì đi thi không sợ.' },
  { ja: '初心{しょしん}忘{わす}るべからず', literal: 'Đừng quên tâm thế ban đầu', meaning: 'Luôn giữ sự khiêm tốn và nhiệt huyết lúc mới bắt đầu.' },
  { ja: '郷{ごう}に入{い}っては郷{ごう}に従{したが}え', literal: 'Vào làng thì theo lệ làng', meaning: 'Nhập gia tùy tục.' },
  { ja: '腹{はら}が減{へ}っては戦{いくさ}ができぬ', literal: 'Bụng đói thì không đánh trận được', meaning: 'Có thực mới vực được đạo: ăn no rồi hãy học.' },
];

const dayNumber = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};
export const kotowazaFor = (ymd: string) => KOTOWAZA[((dayNumber(ymd) % KOTOWAZA.length) + KOTOWAZA.length) % KOTOWAZA.length];

/** 猿{さる}も → [{ base: '猿', ruby: 'さる' }, { base: 'も' }]. */
export function rubyParts(ja: string): { base: string; ruby?: string }[] {
  const out: { base: string; ruby?: string }[] = [];
  const re = /([^{}]+?)\{([^}]+)\}|([^{}]+)/g;
  for (const m of ja.matchAll(re)) {
    if (m[3]) { out.push({ base: m[3] }); continue; }
    // Phần trước chữ Hán (kana) tách riêng để furigana chỉ nằm trên chữ Hán.
    const text = m[1], kanjiStart = text.search(/[㐀-鿿々]+$/);
    if (kanjiStart > 0) out.push({ base: text.slice(0, kanjiStart) });
    out.push({ base: kanjiStart >= 0 ? text.slice(kanjiStart) : text, ruby: m[2] });
  }
  return out;
}

/** Câu không có furigana, để đọc to. */
export const plainReading = (ja: string) => rubyParts(ja).map(p => p.ruby || p.base).join('');
