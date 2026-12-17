// Fixed-layout DLP v1 delegate and Anchor process_undelegation.
FN int system_account(Account *s){
    return s->executable && !(s->key[0]|s->key[1]|s->key[2]|s->key[3]);
}
FN int canonical(Slice *seeds,u64 n,u64 *pid,Account *a,u8 *bump){
    u64 key[4]={0};
    return !((u64(*)(Slice*,u64,u64*,u64*,u8*))0x48504a38ULL)(seeds,n,pid,key,bump)
        && equal(key,a->key);
}
FN Info view(Account *v){
    return (Info){v->key,&v->lamports,v->len,v->data,v->owner,0,v->signer,v->writable,v->executable};
}
FN u64 signed_call(Invoke *ix,Info *infos,Slice *seeds,u64 count){
    Slice group={seeds,count};
    return ((u64(*)(Invoke*,Info*,u64,Slice*,u64))0xa22b9c85ULL)(ix,infos,ix->count,&group,1);
}
FN u64 create_state(Account *p,Account *m,Account *sys,u64 *pid,Slice *seeds,u64 count,u64 rent){
    CHECK(system_account(sys)&&p->writable&&p->signer&&m->writable&&!m->len&&!m->lamports,83);
    u8 data[52]={0};
    for(int i=0;i<8;i++)data[4+i]=rent>>(8*i);
    data[12]=STATE_SIZE&255;data[13]=STATE_SIZE>>8;
    for(int i=0;i<32;i++)data[20+i]=((u8*)pid)[i];
    Meta keys[2]={{p->key,1,1},{m->key,1,1}};
    Info infos[2]={view(p),view(m)};
    Invoke call={sys->key,keys,2,data,52};
    return signed_call(&call,infos,seeds,count);
}
FN u64 le32(u8 *d){
    return d[0]|((u64)d[1]<<8)|((u64)d[2]<<16)|((u64)d[3]<<24);
}
// Borsh Vec<Vec<u8>> ["match", challenger, nonce]. Only the bump is derived.
FN int bind_match(u8 *d,Slice *s,u8 *bump,Account *m,u64 *pid,u64 *player){
    if(le32(d)!=3||le32(d+4)!=5||le32(d+8)!=0x6374616d||d[12]!='h'||
       le32(d+13)!=32||le32(d+49)!=32)return 0;
    for(int i=0;i<4;i++)if(word(d+17+i*8)!=player[i])return 0;
    s[0]=(Slice){d+8,5};s[1]=(Slice){d+17,32};s[2]=(Slice){d+53,32};s[3]=(Slice){bump,1};
    return canonical(s,3,pid,m,bump);
}
FN u64 delegate_match(Account **a,u8 *ix,u64 *pid){
    Account *p=a[0],*m=a[1],*b=a[3],*dlp=a[7];
    CHECK(ix[0]==8&&!word(ix+1)&&le32(ix+9)==0xffffffff&&ix[98]==1,84);
    CHECK(word(ix+99)|word(ix+107)|word(ix+115)|word(ix+123),84);
    CHECK(dlp_key(dlp->key)&&dlp->executable&&equal(a[2]->key,pid)&&a[2]->executable,85);
    CHECK(m->writable&&equal(m->owner,pid)&&m->len==STATE_SIZE&&m->data[0]==1&&!m->data[1],86);
    CHECK(equal((u64*)(m->data+40),p->key)&&p->signer,87);
    u8 bump=0,bb=0;
    Slice seeds[4];
    CHECK(bind_match(ix+13,seeds,&bump,m,pid,p->key),88);
    u64 prefix=0x726566667562ULL;
    Slice buf[3]={{&prefix,6},{m->key,32},{&bb,1}};
    CHECK(canonical(buf,2,pid,b,&bb),89);
    if(b->lamports){
        CHECK(system_account(a[6])&&equal(b->owner,a[6]->key)&&!b->len&&b->writable,90);
        Meta key={b->key,1,1};
        Info info=view(b);
        u8 allocate[12]={0};allocate[0]=8;allocate[4]=STATE_SIZE&255;allocate[5]=STATE_SIZE>>8;
        Invoke alloc={a[6]->key,&key,1,allocate,12};
        CHECK(!signed_call(&alloc,&info,buf,3),90);
        info=view(b);
        u8 assign[36]={1};
        for(int i=0;i<32;i++)assign[4+i]=((u8*)pid)[i];
        Invoke own={a[6]->key,&key,1,assign,36};
        CHECK(!signed_call(&own,&info,buf,3),90);
    }else{
        CHECK(!create_state(p,b,a[6],pid,buf,3,0),90);
    }
    CHECK(b->len==STATE_SIZE&&equal(b->owner,pid),90);
    for(int i=0;i<STATE_SIZE/8;i++){
        ((u64*)b->data)[i]=((u64*)m->data)[i];
        ((u64*)m->data)[i]=0;
    }
    copy(m->owner,dlp->key);
    Meta keys[7];Info infos[7];
    for(int i=0;i<7;i++){
        keys[i]=(Meta){a[i]->key,i!=2&&i!=6,i<2};
        infos[i]=view(a[i]);
    }
    Invoke call={dlp->key,keys,7,ix+1,130};
    CHECK(!signed_call(&call,infos,seeds,4),91);
    CHECK(equal(b->owner,pid)&&p->lamports<=~0ULL-b->lamports,92);
    p->lamports+=b->lamports;b->lamports=0;
    b->len=0;copy(b->owner,a[6]->key);
    return 0;
}
FN u64 restore_match(Account **a,u8 *ix,u64 *pid){
    Account *m=a[0],*b=a[1];
    CHECK(word(ix)==0xa7332530ce291cc4ULL,93);
    CHECK(b->signer&&dlp_key(b->owner)&&b->len==STATE_SIZE&&!b->executable,94);
    u64 prefix[3];prefix[0]=0x6167656c65646e75ULL;prefix[1]=0x65666675622d6574ULL;prefix[2]=0x72;
    Slice buf[2]={{prefix,17},{m->key,32}};
    u8 bb=0,bump=0;
    CHECK(canonical(buf,2,b->owner,b,&bb),95);
    Slice seeds[4];
    CHECK(bind_match(ix+8,seeds,&bump,m,pid,(u64*)(b->data+40)),96);
    CHECK(b->data[0]>=1&&b->data[0]<=3&&b->data[1]<=7,97);
    // Support the standard rent exemption multipliers, fail closed on unknown schedules.
    u64 rent[3]={0};
    CHECK(!((u64(*)(u64*))0xbf7188f6ULL)(rent),98);
    u64 multiplier=rent[1]==0x4000000000000000ULL?2:rent[1]==0x3ff0000000000000ULL?1:0;
    CHECK(multiplier&&rent[0]&&rent[0]<1000000000,98);
    CHECK(!create_state(a[2],m,a[3],pid,seeds,4,rent[0]*(STATE_SIZE+128)*multiplier)&&m->len==STATE_SIZE,99);
    for(int i=0;i<STATE_SIZE/8;i++)((u64*)m->data)[i]=((u64*)b->data)[i];
    return 0;
}
