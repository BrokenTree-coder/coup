function toRankingDto(doc) {
    if (!doc) return null;
    return {
        name: doc.name,
        victories: doc.victories,
        updatedAt: doc.updatedAt || null
    };
}

function toRankingListDto(docs) {
    return (docs || []).map(toRankingDto);
}

module.exports = { toRankingDto, toRankingListDto };
