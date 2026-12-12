(() => {
 const shared=[['weapons','武器'],['skills','技能'],['maps','地图'],['scenes','场景'],['props','杂物'],['characters','角色'],['decor','装饰']];
 const games={spl2:{key:'spl2',name:'喷2',defaultSection:'weapons',sections:[['weapons','武器'],['characters','角色'],['headgear','发饰'],['clothes','衣服'],['shoes','鞋子'],['accessories','配件'],['maps','地图'],['enemies','敌人'],['scenes','场景'],['sub-special','技能'],['props','杂物']]},spl3:{key:'spl3',name:'喷3',defaultSection:'weapons',sections:[['weapons','武器'],['sub-special','技能'],['maps','地图'],['scenes','场景'],['props','杂物'],['characters','角色'],['headgear','发饰'],['clothes','衣服'],['shoes','鞋子'],['decor','装饰']]},raiders:{key:'raiders',name:'涂击队',defaultSection:'weapons',sections:[...shared.slice(0,-1),['clothing','服装'],shared.at(-1)]},phantom:{key:'phantom',name:'秩序',emptyMessage:'资源待补充',defaultSection:'weapons',sections:shared}};
 const params=new URLSearchParams(location.search);const game=games[params.get('game')]||games.spl3;window.libraryGame=game;
 document.documentElement.dataset.game=game.key;
})();
