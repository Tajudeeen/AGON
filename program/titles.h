// Local AGON title variant. Strategy [v, rules(3), pad(4), creator, title].
// Title [v, crest, pad(6), strategy, holder, revision(u64 LE)].
// Both account addresses must sign creation. Neither account can be rebound.
FN int paired(Account *s,Account *t,u64 *pid){
    return s->len==72&&t->len==80&&s->data[0]==2&&t->data[0]==1&&
        equal(s->owner,pid)&&equal(t->owner,pid)&&!s->executable&&!t->executable&&
        equal((u64*)(s->data+40),t->key)&&equal((u64*)(t->data+8),s->key);
}
FN u64 title_instruction(Account **a,u64 n,u8 *ix,u64 len,u64 *pid){
    if(len==4){ // [strategy, title, creator]
        Account *s=a[0],*t=a[1];
        CHECK(n==3&&ix[0]==0&&s->len==72&&t->len==80,5);
        CHECK(t->writable&&equal(t->owner,pid)&&!t->executable,4);
        CHECK(s->signer&&t->signer&&a[2]->signer,25);
        CHECK(!s->data[0]&&!t->data[0]&&valid(ix+1),6);
        s->data[0]=2;
        for(int i=1;i<=3;i++)s->data[i]=ix[i];
        copy((u64*)(s->data+8),a[2]->key);
        copy((u64*)(s->data+40),t->key);
        t->data[0]=1;
        t->data[1]=0;
        copy((u64*)(t->data+8),s->key);
        copy((u64*)(t->data+40),a[2]->key);
        *(u64*)(t->data+72)=0;
        return 0;
    }
    // [title, strategy, current holder, optional accepting holder]
    Account *t=a[0];
    CHECK(paired(a[1],t,pid),11);
    CHECK(a[2]->signer&&equal((u64*)(t->data+40),a[2]->key),25);
    u64 rev=*(u64*)(t->data+72);
    CHECK(rev!=~0ULL&&word(ix+2)==rev,26);
    if(n==3){
        CHECK(ix[0]==4&&ix[1]<4&&ix[1]!=t->data[1],27);
        t->data[1]=ix[1];
    }else{
        CHECK(ix[0]==5&&!ix[1]&&a[3]->signer,29);
        copy((u64*)(t->data+40),a[3]->key);
    }
    *(u64*)(t->data+72)=rev+1;
    return 0;
}
